import type { DataStore } from '@x10/shared/data';
import { addDays } from '@x10/shared/lib';
import type { SeedContext } from '@x10/shared/runtime';

import { ROLES, SLOTS } from './domain/config';
import { buildDayWeightMap, defaultDayWeight, evaluateSwap, resolveEffectiveShifts, solveRota } from './domain/rules';
import type { HolidayDay, Leave, Member, Schema, Shift } from './model';

const ROSTER: Array<{ sub: string; name: string; level: 'primary' | 'secondary'; carry: number }> = [
  { sub: 'demo-pri-1', name: 'Maren Lindqvist', level: 'primary', carry: -6 },
  { sub: 'demo-pri-2', name: 'Devon Okafor', level: 'primary', carry: -2 },
  { sub: 'demo-pri-3', name: 'Sora Takahashi', level: 'primary', carry: 0 },
  { sub: 'demo-pri-4', name: 'Tomasz Kowalski', level: 'primary', carry: 4 },
  { sub: 'demo-pri-5', name: 'Priya Nair', level: 'primary', carry: 8 },
  { sub: 'demo-sec-1', name: 'Clara Rossi', level: 'secondary', carry: -4 },
  { sub: 'demo-sec-2', name: 'Jonas Berg', level: 'secondary', carry: 0 },
  { sub: 'demo-sec-3', name: 'Nadia Haddad', level: 'secondary', carry: 3 },
  { sub: 'demo-sec-4', name: 'Owen Gallagher', level: 'secondary', carry: 6 },
];

/**
 * Deterministic 21-day holiday rota starting 3 days after ctx.now.
 * 9 engineers (5 primary, 4 secondary-only) with carries from -6 to +8,
 * solver output with one flagged peak-day double, two pending swaps,
 * three leave periods, and one unfilled night shift.
 */
export async function seed(store: DataStore<Schema>, ctx: SeedContext): Promise<void> {
  const manager = ctx.people[0];
  const startIso = addDays(ctx.now, 3);
  const endIso = addDays(ctx.now, 23);

  const rota = await store.repo('Rota').create({
    name: 'Winter Solstice & New Year On-Call',
    team: 'Core Platform SRE',
    startsOn: startIso,
    endsOn: endIso,
    managerSub: manager.sub,
    status: 'draft',
  });

  const members: Member[] = [];
  for (const r of ROSTER) {
    const m = await store.repo('Member').create({
      rotaId: rota.id,
      managerSub: manager.sub,
      personSub: r.sub,
      personName: r.name,
      level: r.level,
      carry: r.carry,
    });
    members.push(m);
  }

  // 21 holiday days: anchor peak holiday weights onto days 6, 7, 8, 13, 14 if not already Dec 24-Jan 1
  const peakOverrides: Record<number, { weight: number; label: string }> = {
    6: { weight: 3.0, label: 'Christmas Eve' },
    7: { weight: 4.0, label: 'Christmas Day' },
    8: { weight: 3.0, label: 'Boxing Day' },
    13: { weight: 3.5, label: "New Year's Eve" },
    14: { weight: 3.5, label: "New Year's Day" },
  };

  const days: HolidayDay[] = [];
  for (let i = 0; i < 21; i++) {
    const dayIso = addDays(startIso, i);
    const def = defaultDayWeight(dayIso);
    const ov = peakOverrides[i];
    const d = await store.repo('HolidayDay').create({
      rotaId: rota.id,
      managerSub: manager.sub,
      day: dayIso,
      weight: ov ? ov.weight : def.weight,
      label: ov ? ov.label : def.label,
    });
    days.push(d);
  }

  // Three leave periods
  const leaves: Leave[] = [
    await store.repo('Leave').create({
      rotaId: rota.id,
      personSub: 'demo-pri-1',
      startsOn: addDays(startIso, 6),
      endsOn: addDays(startIso, 8),
      note: 'Visiting family in Gothenburg',
    }),
    await store.repo('Leave').create({
      rotaId: rota.id,
      personSub: 'demo-pri-3',
      startsOn: addDays(startIso, 12),
      endsOn: addDays(startIso, 14),
      note: 'New Year travel',
    }),
    await store.repo('Leave').create({
      rotaId: rota.id,
      personSub: 'demo-sec-1',
      startsOn: addDays(startIso, 2),
      endsOn: addDays(startIso, 4),
      note: 'Winter break',
    }),
  ];

  // Create all 21 × 3 × 2 = 126 shifts in memory, solve deterministically, then persist
  const rawShifts: Shift[] = [];
  for (let i = 0; i < days.length; i++) {
    for (const slot of SLOTS) {
      for (const role of ROLES) {
        rawShifts.push({
          id: `tmp-${i}-${slot}-${role}`,
          rotaId: rota.id,
          managerSub: manager.sub,
          day: days[i].day,
          slot,
          role,
          memberSub: null,
        });
      }
    }
  }

  const dayWeights = buildDayWeightMap(days);
  const solved = solveRota(rawShifts, members, leaves, dayWeights, 2026);

  // Leave one night shift unfilled (day index 17, night, primary)
  const unfilledTmpId = 'tmp-17-night-primary';
  solved.assignments.set(unfilledTmpId, null);

  const persistedShifts: Shift[] = [];
  for (const sh of rawShifts) {
    const created = await store.repo('Shift').create({
      rotaId: rota.id,
      managerSub: manager.sub,
      day: sh.day,
      slot: sh.slot,
      role: sh.role,
      memberSub: solved.assignments.get(sh.id) ?? null,
    });
    persistedShifts.push(created);
  }

  // Create 1 accepted swap + 2 pending swaps that satisfy all hard constraints
  const effective = resolveEffectiveShifts(persistedShifts, [], []);
  const swapRepo = store.repo('Swap');
  const replyRepo = store.repo('SwapReply');

  let pendingCreated = 0;
  let acceptedCreated = 0;
  const usedShiftIds = new Set<string>();

  for (const sh of effective) {
    if (pendingCreated >= 2 && acceptedCreated >= 1) break;
    if (!sh.effectiveMemberSub || usedShiftIds.has(sh.id)) continue;
    // Pick a candidate receiver
    const targetSub =
      pendingCreated === 0
        ? 'demo-pri-1'
        : pendingCreated === 1
          ? 'demo-pri-2'
          : 'demo-pri-5';
    if (sh.effectiveMemberSub === targetSub) continue;
    const ev = evaluateSwap(sh.id, sh.effectiveMemberSub, targetSub, effective, members, leaves, dayWeights);
    if (!ev.allowed) continue;

    usedShiftIds.add(sh.id);
    if (acceptedCreated < 1) {
      const sw = await swapRepo.create({
        rotaId: rota.id,
        shiftId: sh.id,
        fromSub: sh.effectiveMemberSub,
        toSub: targetSub,
        at: addDays(ctx.now, -1),
      });
      await replyRepo.create({
        swapId: sw.id,
        rotaId: rota.id,
        replierSub: targetSub,
        accept: true,
        at: addDays(ctx.now, -1),
      });
      sh.effectiveMemberSub = targetSub;
      acceptedCreated += 1;
    } else {
      await swapRepo.create({
        rotaId: rota.id,
        shiftId: sh.id,
        fromSub: sh.effectiveMemberSub,
        toSub: targetSub,
        at: ctx.now.toISOString(),
      });
      pendingCreated += 1;
    }
  }
}
