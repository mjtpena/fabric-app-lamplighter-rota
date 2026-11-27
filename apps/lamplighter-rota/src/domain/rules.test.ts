import { describe, expect, it } from 'vitest';

import type { HolidayDay, Leave, Member, Shift, Swap, SwapReply } from '../model';
import {
  buildDayWeightMap,
  canPublishRota,
  checkAllViolations,
  computeBurdenLedger,
  defaultDayWeight,
  evaluateSwap,
  resolveEffectiveShifts,
  shiftBurden,
  solveRota,
} from './rules';

function makeMembers(): Member[] {
  return [
    { id: 'm1', rotaId: 'r1', managerSub: 'mgr', personSub: 'p1', personName: 'A. Chen', level: 'primary', carry: -6 },
    { id: 'm2', rotaId: 'r1', managerSub: 'mgr', personSub: 'p2', personName: 'B. Patel', level: 'primary', carry: -2 },
    { id: 'm3', rotaId: 'r1', managerSub: 'mgr', personSub: 'p3', personName: 'C. Novak', level: 'primary', carry: 0 },
    { id: 'm4', rotaId: 'r1', managerSub: 'mgr', personSub: 'p4', personName: 'D. Okafor', level: 'primary', carry: 4 },
    { id: 'm5', rotaId: 'r1', managerSub: 'mgr', personSub: 'p5', personName: 'E. Lind', level: 'primary', carry: 8 },
    { id: 'm6', rotaId: 'r1', managerSub: 'mgr', personSub: 'p6', personName: 'F. Rossi', level: 'secondary', carry: -4 },
    { id: 'm7', rotaId: 'r1', managerSub: 'mgr', personSub: 'p7', personName: 'G. Sato', level: 'secondary', carry: 0 },
    { id: 'm8', rotaId: 'r1', managerSub: 'mgr', personSub: 'p8', personName: 'H. Meyer', level: 'secondary', carry: 3 },
    { id: 'm9', rotaId: 'r1', managerSub: 'mgr', personSub: 'p9', personName: 'I. Silva', level: 'secondary', carry: 6 },
  ];
}

function makeDaysAndShifts(numDays = 21, startIso = '2026-12-18'): { days: HolidayDay[]; shifts: Shift[] } {
  const days: HolidayDay[] = [];
  const shifts: Shift[] = [];
  const [y, m, d] = startIso.split('-').map(Number);
  const slots: Array<'day' | 'evening' | 'night'> = ['day', 'evening', 'night'];
  const roles: Array<'primary' | 'secondary'> = ['primary', 'secondary'];

  for (let i = 0; i < numDays; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    const iso = dt.toISOString();
    const def = defaultDayWeight(iso);
    days.push({ id: `d-${i}`, rotaId: 'r1', managerSub: 'mgr', day: iso, weight: def.weight, label: def.label });
    for (const slot of slots) {
      for (const role of roles) {
        shifts.push({
          id: `s-${i}-${slot}-${role}`,
          rotaId: 'r1',
          managerSub: 'mgr',
          day: iso,
          slot,
          role,
          memberSub: null,
        });
      }
    }
  }
  return { days, shifts };
}

describe('Lamplighter Rota domain rules', () => {
  it('AC3: Christmas Day primary day shift scores 4.0 × 8 h × 1 = 32 points', () => {
    const xmas = defaultDayWeight('2026-12-25T00:00:00.000Z');
    expect(xmas.weight).toBe(4.0);
    expect(shiftBurden('day', 'primary', xmas.weight)).toBe(32);
    expect(shiftBurden('night', 'primary', xmas.weight)).toBe(60);
    expect(shiftBurden('evening', 'secondary', xmas.weight)).toBe(11.52);
  });

  it('AC1: solver never violates rest, leave, or consecutive-day rules in 200 random seeds', () => {
    const members = makeMembers();
    const { days, shifts } = makeDaysAndShifts(21, '2026-12-18');
    const dayWeights = buildDayWeightMap(days);
    const leaves: Leave[] = [
      { id: 'l1', rotaId: 'r1', personSub: 'p1', startsOn: '2026-12-24T00:00:00.000Z', endsOn: '2026-12-26T00:00:00.000Z', note: 'Family' },
      { id: 'l2', rotaId: 'r1', personSub: 'p3', startsOn: '2026-12-30T00:00:00.000Z', endsOn: '2027-01-01T00:00:00.000Z', note: 'Travel' },
      { id: 'l3', rotaId: 'r1', personSub: 'p6', startsOn: '2026-12-20T00:00:00.000Z', endsOn: '2026-12-22T00:00:00.000Z', note: null },
    ];

    for (let seed = 1; seed <= 200; seed++) {
      const res = solveRota(shifts, members, leaves, dayWeights, seed);
      const assigned = shifts.map((s) => ({
        ...s,
        memberSub: res.assignments.get(s.id) ?? null,
        effectiveMemberSub: res.assignments.get(s.id) ?? null,
        swappedCount: 0,
      }));
      const hardViolations = checkAllViolations(assigned, members, leaves, dayWeights).filter((v) => v.hard);
      expect(hardViolations).toEqual([]);
    }
  }, 30_000);

  it('AC2: offered swap that breaks 11-hour rest for the receiver is refused and names the shifts', () => {
    const members = makeMembers().slice(0, 2);
    const { days } = makeDaysAndShifts(3, '2026-12-24');
    const dayWeights = buildDayWeightMap(days);
    const shifts: Shift[] = [
      // p1 holds Dec 24 night (22:00 -> Dec 25 08:00)
      { id: 's-night', rotaId: 'r1', managerSub: 'mgr', day: '2026-12-24T00:00:00.000Z', slot: 'night', role: 'primary', memberSub: 'p1' },
      // p2 holds Dec 25 day (08:00 -> 16:00) — 0h rest after Dec 24 night!
      { id: 's-day', rotaId: 'r1', managerSub: 'mgr', day: '2026-12-25T00:00:00.000Z', slot: 'day', role: 'primary', memberSub: 'p2' },
    ];
    const effective = resolveEffectiveShifts(shifts, [], []);
    const evaluation = evaluateSwap('s-night', 'p1', 'p2', effective, members, [], dayWeights);

    expect(evaluation.allowed).toBe(false);
    expect(evaluation.reasons[0]).toContain('2026-12-24 night (primary)');
    expect(evaluation.reasons[0]).toContain('2026-12-25 day (primary)');
    expect(evaluation.reasons[0]).toContain('0h rest');
  });

  it('AC4: member with carry -6 receives less burden than member with carry +8 in the seeded solve', () => {
    const members = makeMembers();
    const { days, shifts } = makeDaysAndShifts(21, '2026-12-18');
    const dayWeights = buildDayWeightMap(days);
    const res = solveRota(shifts, members, [], dayWeights, 2026);
    const effective = shifts.map((s) => ({
      ...s,
      memberSub: res.assignments.get(s.id) ?? null,
      effectiveMemberSub: res.assignments.get(s.id) ?? null,
      swappedCount: 0,
    }));
    const ledger = computeBurdenLedger(effective, members, dayWeights);
    const minus6 = ledger.find((r) => r.member.personSub === 'p1')!;
    const plus8 = ledger.find((r) => r.member.personSub === 'p5')!;
    expect(minus6.burden).toBeLessThan(plus8.burden);
  });

  it('AC5 & Rule 5: accepted swap replays onto effective holder and publish blocks unfilled shifts', () => {
    const members = makeMembers().slice(0, 2);
    const { days } = makeDaysAndShifts(2, '2026-12-24');
    const dayWeights = buildDayWeightMap(days);
    const shifts: Shift[] = [
      { id: 's1', rotaId: 'r1', managerSub: 'mgr', day: '2026-12-24T00:00:00.000Z', slot: 'day', role: 'primary', memberSub: 'p1' },
      { id: 's2', rotaId: 'r1', managerSub: 'mgr', day: '2026-12-25T00:00:00.000Z', slot: 'night', role: 'primary', memberSub: null },
    ];
    const swaps: Swap[] = [
      { id: 'sw1', rotaId: 'r1', shiftId: 's1', fromSub: 'p1', toSub: 'p2', at: '2026-12-20T10:00:00.000Z' },
    ];
    const replies: SwapReply[] = [
      { id: 'rp1', swapId: 'sw1', rotaId: 'r1', replierSub: 'p2', accept: true, at: '2026-12-20T11:00:00.000Z' },
    ];
    const effective = resolveEffectiveShifts(shifts, swaps, replies);
    expect(effective[0].effectiveMemberSub).toBe('p2');
    expect(effective[0].swappedCount).toBe(1);

    const pub = canPublishRota(effective, members, [], dayWeights);
    expect(pub.ok).toBe(false);
    expect(pub.reasons[0]).toContain('1 unfilled shift');
  });
});
