import type { HolidayDay, Leave, Member, Shift, ShiftRole, ShiftSlot, Swap, SwapReply } from '../model';
import {
  HOLIDAY_WEIGHTS,
  MAX_CONSECUTIVE_DAYS,
  MIN_REST_H,
  PEAK_WEIGHT_THRESHOLD,
  ROLE_FACTOR,
  SLOT_FACTOR,
  SLOT_HOURS,
  SLOT_START_HOUR,
  SOLVER_MAX_ITERATIONS,
  WEEKDAY_WEIGHT,
  WEEKEND_WEIGHT,
} from './config';

export interface EffectiveShift extends Shift {
  effectiveMemberSub: string | null;
  swappedCount: number;
}

export type ViolationKind = 'leave' | 'rest' | 'consecutive' | 'peak-double' | 'level';

export interface Violation {
  kind: ViolationKind;
  hard: boolean;
  memberSub: string;
  shiftId: string;
  relatedShiftId?: string;
  message: string;
}

export interface LedgerRow {
  member: Member;
  shiftCount: number;
  peakCount: number;
  burden: number;
  adjustedBurden: number;
  nextCarry: number;
}

export interface SolveResult {
  assignments: Map<string, string | null>;
  gini: number;
  spread: number;
  unfilledCount: number;
  peakDoubleCount: number;
  iterations: number;
}

export interface SwapEvaluation {
  allowed: boolean;
  reasons: string[];
  fromDelta: number;
  toDelta: number;
  fromBefore: number;
  fromAfter: number;
  toBefore: number;
  toAfter: number;
  meanBurden: number;
  closerToMean: 'from' | 'to' | 'both' | 'neither';
}

export function dateKey(iso: string): string {
  return iso.slice(0, 10);
}

export function dayNumber(iso: string): number {
  const [y, m, d] = dateKey(iso).split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function defaultDayWeight(iso: string): { weight: number; label: string } {
  const key = dateKey(iso);
  const mmdd = key.slice(5, 10);
  if (HOLIDAY_WEIGHTS[mmdd]) return HOLIDAY_WEIGHTS[mmdd];
  const [y, m, d] = key.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (dow === 0 || dow === 6) {
    return { weight: WEEKEND_WEIGHT, label: dow === 6 ? 'Saturday' : 'Sunday' };
  }
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return { weight: WEEKDAY_WEIGHT, label: names[dow] };
}

/** Rule 1: Burden = slotHours × dayWeight × slotFactor × roleFactor */
export function shiftBurden(slot: ShiftSlot, role: ShiftRole, dayWeight: number): number {
  const raw = SLOT_HOURS[slot] * dayWeight * SLOT_FACTOR[slot] * ROLE_FACTOR[role];
  return Math.round(raw * 100) / 100;
}

export function shiftIntervalHours(dayIso: string, slot: ShiftSlot): { startH: number; endH: number } {
  const baseH = dayNumber(dayIso) * 24;
  const startH = baseH + SLOT_START_HOUR[slot];
  return { startH, endH: startH + SLOT_HOURS[slot] };
}

export function shiftLabel(shift: Pick<Shift, 'day' | 'slot' | 'role'>): string {
  return `${dateKey(shift.day)} ${shift.slot} (${shift.role})`;
}

/** Replay accepted swaps chronologically to derive each shift's current holder. */
export function resolveEffectiveShifts(
  shifts: Shift[],
  swaps: Swap[],
  replies: SwapReply[],
): EffectiveShift[] {
  const acceptedBySwap = new Map<string, SwapReply>();
  for (const r of replies) {
    if (r.accept) acceptedBySwap.set(r.swapId, r);
  }
  const acceptedSwaps = swaps
    .filter((s) => acceptedBySwap.has(s.id))
    .sort((a, b) => {
      const ra = acceptedBySwap.get(a.id)!;
      const rb = acceptedBySwap.get(b.id)!;
      return ra.at.localeCompare(rb.at) || a.at.localeCompare(b.at);
    });

  const holderByShift = new Map<string, { sub: string | null; count: number }>();
  for (const sh of shifts) {
    holderByShift.set(sh.id, { sub: sh.memberSub, count: 0 });
  }
  for (const sw of acceptedSwaps) {
    const cur = holderByShift.get(sw.shiftId);
    if (cur && cur.sub === sw.fromSub) {
      holderByShift.set(sw.shiftId, { sub: sw.toSub, count: cur.count + 1 });
    }
  }
  return shifts.map((sh) => {
    const h = holderByShift.get(sh.id)!;
    return { ...sh, effectiveMemberSub: h.sub, swappedCount: h.count };
  });
}

export function isOnLeave(personSub: string, dayIso: string, leaves: Leave[]): boolean {
  const d = dateKey(dayIso);
  for (const lv of leaves) {
    if (lv.personSub !== personSub) continue;
    if (d >= dateKey(lv.startsOn) && d <= dateKey(lv.endsOn)) return true;
  }
  return false;
}

export function buildDayWeightMap(days: HolidayDay[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const d of days) map.set(dateKey(d.day), d.weight);
  return map;
}

/** Rule 2: Hard constraints (leave, 11h rest, max 4 consecutive days, level) + soft peak-day double flag. */
export function checkMemberViolations(
  member: Member,
  memberShifts: Array<Pick<Shift, 'id' | 'day' | 'slot' | 'role'>>,
  leaves: Leave[],
  dayWeights: Map<string, number>,
): Violation[] {
  const violations: Violation[] = [];
  const sorted = [...memberShifts].sort((a, b) => {
    const ia = shiftIntervalHours(a.day, a.slot);
    const ib = shiftIntervalHours(b.day, b.slot);
    return ia.startH - ib.startH;
  });

  // 1. Leave & level
  for (const sh of sorted) {
    if (sh.role === 'primary' && member.level === 'secondary') {
      violations.push({
        kind: 'level',
        hard: true,
        memberSub: member.personSub,
        shiftId: sh.id,
        message: `${member.personName} is secondary-only and cannot hold primary shift ${shiftLabel(sh)}.`,
      });
    }
    if (isOnLeave(member.personSub, sh.day, leaves)) {
      violations.push({
        kind: 'leave',
        hard: true,
        memberSub: member.personSub,
        shiftId: sh.id,
        message: `${member.personName} is on leave during ${shiftLabel(sh)}.`,
      });
    }
  }

  // 2. 11-hour rest between consecutive shifts
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const pInt = shiftIntervalHours(prev.day, prev.slot);
    const cInt = shiftIntervalHours(curr.day, curr.slot);
    const restH = cInt.startH - pInt.endH;
    if (restH < MIN_REST_H) {
      violations.push({
        kind: 'rest',
        hard: true,
        memberSub: member.personSub,
        shiftId: curr.id,
        relatedShiftId: prev.id,
        message: `${member.personName} has only ${restH}h rest (minimum ${MIN_REST_H}h) between ${shiftLabel(prev)} and ${shiftLabel(curr)}.`,
      });
    }
  }

  // 3. Max 4 consecutive calendar days
  const uniqueDays = Array.from(new Set(sorted.map((s) => dayNumber(s.day)))).sort((a, b) => a - b);
  let run = 1;
  for (let i = 1; i < uniqueDays.length; i++) {
    if (uniqueDays[i] === uniqueDays[i - 1] + 1) {
      run += 1;
      if (run > MAX_CONSECUTIVE_DAYS) {
        const offending = sorted.find((s) => dayNumber(s.day) === uniqueDays[i])!;
        violations.push({
          kind: 'consecutive',
          hard: true,
          memberSub: member.personSub,
          shiftId: offending.id,
          message: `${member.personName} exceeds ${MAX_CONSECUTIVE_DAYS} consecutive days on ${shiftLabel(offending)}.`,
        });
      }
    } else {
      run = 1;
    }
  }

  // 4. Peak-day double (soft flag)
  const peakDays = new Map<string, Pick<Shift, 'id' | 'day' | 'slot' | 'role'>>();
  for (const sh of sorted) {
    const w = dayWeights.get(dateKey(sh.day)) ?? defaultDayWeight(sh.day).weight;
    if (w >= PEAK_WEIGHT_THRESHOLD && !peakDays.has(dateKey(sh.day))) {
      peakDays.set(dateKey(sh.day), sh);
    }
  }
  if (peakDays.size > 1) {
    const list = Array.from(peakDays.values());
    for (let i = 1; i < list.length; i++) {
      violations.push({
        kind: 'peak-double',
        hard: false,
        memberSub: member.personSub,
        shiftId: list[i].id,
        relatedShiftId: list[0].id,
        message: `${member.personName} holds multiple peak days (${dateKey(list[0].day)} and ${dateKey(list[i].day)}).`,
      });
    }
  }

  return violations;
}

export function checkAllViolations(
  effectiveShifts: EffectiveShift[],
  members: Member[],
  leaves: Leave[],
  dayWeights: Map<string, number>,
): Violation[] {
  const byMember = new Map<string, EffectiveShift[]>();
  for (const sh of effectiveShifts) {
    if (!sh.effectiveMemberSub) continue;
    const arr = byMember.get(sh.effectiveMemberSub) ?? [];
    arr.push(sh);
    byMember.set(sh.effectiveMemberSub, arr);
  }
  const all: Violation[] = [];
  for (const m of members) {
    const list = byMember.get(m.personSub) ?? [];
    all.push(...checkMemberViolations(m, list, leaves, dayWeights));
  }
  return all;
}

/** Deterministic PRNG (Mulberry32) */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function giniCoefficient(values: number[]): number {
  if (values.length <= 1) return 0;
  const minVal = Math.min(...values);
  const shifted = minVal < 0 ? values.map((v) => v - minVal) : [...values];
  const sum = shifted.reduce((a, b) => a + b, 0);
  if (sum === 0) return 0;
  const sorted = shifted.sort((a, b) => a - b);
  const n = sorted.length;
  let num = 0;
  for (let i = 0; i < n; i++) {
    num += (2 * (i + 1) - n - 1) * sorted[i];
  }
  return Math.round((num / (n * sum)) * 1000) / 1000;
}

function hasHardViolation(
  member: Member,
  memberShifts: Array<Pick<Shift, 'id' | 'day' | 'slot' | 'role'>>,
  leaves: Leave[],
  dayWeights: Map<string, number>,
): boolean {
  return checkMemberViolations(member, memberShifts, leaves, dayWeights).some((v) => v.hard);
}

function countPeakDays(
  memberShifts: Array<Pick<Shift, 'day'>>,
  dayWeights: Map<string, number>,
): number {
  const days = new Set<string>();
  for (const sh of memberShifts) {
    const w = dayWeights.get(dateKey(sh.day)) ?? defaultDayWeight(sh.day).weight;
    if (w >= PEAK_WEIGHT_THRESHOLD) days.add(dateKey(sh.day));
  }
  return days.size;
}

/**
 * Rule 3: Pure seeded solver.
 * Places heaviest unfilled shifts first on the eligible member with lowest running `burden - carry`
 * (preferring members without a peak day when assigning a peak day), then improves via up to 2000
 * pair swaps that reduce variance of `burden - carry` while keeping every hard constraint.
 */
export function solveRota(
  shifts: Shift[],
  members: Member[],
  leaves: Leave[],
  dayWeights: Map<string, number>,
  seedNum = 42,
): SolveResult {
  const rng = mulberry32(seedNum);
  const memberBySub = new Map(members.map((m) => [m.personSub, m]));
  const assignments = new Map<string, string | null>();
  const memberShifts = new Map<string, Shift[]>();
  const burdenBySub = new Map<string, number>();

  for (const m of members) {
    memberShifts.set(m.personSub, []);
    burdenBySub.set(m.personSub, 0);
  }

  const weightOf = (sh: Shift) => dayWeights.get(dateKey(sh.day)) ?? defaultDayWeight(sh.day).weight;
  const burdenOf = (sh: Shift) => shiftBurden(sh.slot, sh.role, weightOf(sh));

  // Keep already-filled shifts if any, otherwise fill heaviest first
  const unfilled: Shift[] = [];
  for (const sh of shifts) {
    if (sh.memberSub && memberBySub.has(sh.memberSub)) {
      assignments.set(sh.id, sh.memberSub);
      memberShifts.get(sh.memberSub)!.push(sh);
      burdenBySub.set(sh.memberSub, (burdenBySub.get(sh.memberSub) ?? 0) + burdenOf(sh));
    } else {
      assignments.set(sh.id, null);
      unfilled.push(sh);
    }
  }

  // Sort unfilled heaviest first; tie-break deterministically with PRNG
  const tie = new Map(unfilled.map((s) => [s.id, rng()]));
  unfilled.sort((a, b) => burdenOf(b) - burdenOf(a) || (tie.get(a.id)! - tie.get(b.id)!));

  for (const sh of unfilled) {
    const isPeak = weightOf(sh) >= PEAK_WEIGHT_THRESHOLD;
    const candidates: Array<{ member: Member; score: number; peakPenalty: number }> = [];
    for (const m of members) {
      const current = memberShifts.get(m.personSub)!;
      const next = [...current, sh];
      if (hasHardViolation(m, next, leaves, dayWeights)) continue;
      const adj = (burdenBySub.get(m.personSub) ?? 0) - m.carry;
      const peakPenalty = isPeak && countPeakDays(current, dayWeights) >= 1 ? 1 : 0;
      candidates.push({ member: m, score: adj, peakPenalty });
    }
    if (candidates.length === 0) continue;
    candidates.sort((a, b) => a.peakPenalty - b.peakPenalty || a.score - b.score || a.member.personSub.localeCompare(b.member.personSub));
    const chosen = candidates[0].member;
    assignments.set(sh.id, chosen.personSub);
    memberShifts.get(chosen.personSub)!.push(sh);
    burdenBySub.set(chosen.personSub, (burdenBySub.get(chosen.personSub) ?? 0) + burdenOf(sh));
  }

  // Pair-swap improvement: target high-vs-low adjusted burden members up to SOLVER_MAX_ITERATIONS
  const filledShifts = shifts.filter((s) => assignments.get(s.id) !== null);
  let iterations = 0;

  if (filledShifts.length >= 2) {
    const maxIters = Math.min(SOLVER_MAX_ITERATIONS, 400);
    for (let iter = 0; iter < maxIters; iter++) {
      iterations = iter + 1;
      // Pick highest and lowest adjusted-burden members (with occasional random pair)
      const ranked = [...members].sort(
        (a, b) =>
          ((burdenBySub.get(b.personSub) ?? 0) - b.carry) -
          ((burdenBySub.get(a.personSub) ?? 0) - a.carry),
      );
      const mA = iter % 3 === 0 ? members[Math.floor(rng() * members.length)] : ranked[0];
      const mB = iter % 3 === 0 ? members[Math.floor(rng() * members.length)] : ranked[ranked.length - 1];
      if (mA.personSub === mB.personSub) continue;

      const listAAll = memberShifts.get(mA.personSub)!;
      const listBAll = memberShifts.get(mB.personSub)!;
      if (listAAll.length === 0 || listBAll.length === 0) continue;

      const sa = listAAll[Math.floor(rng() * listAAll.length)];
      const sb = listBAll[Math.floor(rng() * listBAll.length)];
      const bA = burdenOf(sa);
      const bB = burdenOf(sb);
      if (Math.abs(bA - bB) < 0.001) continue;

      const oldA = (burdenBySub.get(mA.personSub) ?? 0) - mA.carry;
      const oldB = (burdenBySub.get(mB.personSub) ?? 0) - mB.carry;
      const newA = oldA - bA + bB;
      const newB = oldB - bB + bA;
      if (newA * newA + newB * newB >= oldA * oldA + oldB * oldB - 1e-6) continue;

      const listA = listAAll.filter((s) => s.id !== sa.id).concat(sb);
      const listB = listBAll.filter((s) => s.id !== sb.id).concat(sa);
      if (hasHardViolation(mA, listA, leaves, dayWeights)) continue;
      if (hasHardViolation(mB, listB, leaves, dayWeights)) continue;

      assignments.set(sa.id, mB.personSub);
      assignments.set(sb.id, mA.personSub);
      memberShifts.set(mA.personSub, listA);
      memberShifts.set(mB.personSub, listB);
      burdenBySub.set(mA.personSub, (burdenBySub.get(mA.personSub) ?? 0) - bA + bB);
      burdenBySub.set(mB.personSub, (burdenBySub.get(mB.personSub) ?? 0) - bB + bA);
    }
  }
  const adjusted = members.map((m) => Math.round(((burdenBySub.get(m.personSub) ?? 0) - m.carry) * 100) / 100);
  const spread = adjusted.length > 0 ? Math.round((Math.max(...adjusted) - Math.min(...adjusted)) * 100) / 100 : 0;
  const unfilledCount = shifts.filter((s) => !assignments.get(s.id)).length;
  let peakDoubleCount = 0;
  for (const m of members) {
    const peaks = countPeakDays(memberShifts.get(m.personSub)!, dayWeights);
    if (peaks > 1) peakDoubleCount += peaks - 1;
  }

  return {
    assignments,
    gini: giniCoefficient(adjusted),
    spread,
    unfilledCount,
    peakDoubleCount,
    iterations,
  };
}

/** Rule 4: Evaluate a swap offer before creating or accepting it. */
export function evaluateSwap(
  shiftId: string,
  fromSub: string,
  toSub: string,
  effectiveShifts: EffectiveShift[],
  members: Member[],
  leaves: Leave[],
  dayWeights: Map<string, number>,
): SwapEvaluation {
  const shift = effectiveShifts.find((s) => s.id === shiftId);
  const fromMember = members.find((m) => m.personSub === fromSub);
  const toMember = members.find((m) => m.personSub === toSub);

  if (!shift || !fromMember || !toMember) {
    return {
      allowed: false,
      reasons: ['Shift or member not found.'],
      fromDelta: 0,
      toDelta: 0,
      fromBefore: 0,
      fromAfter: 0,
      toBefore: 0,
      toAfter: 0,
      meanBurden: 0,
      closerToMean: 'neither',
    };
  }
  if (fromSub === toSub) {
    return {
      allowed: false,
      reasons: ['Cannot swap a shift with yourself.'],
      fromDelta: 0,
      toDelta: 0,
      fromBefore: 0,
      fromAfter: 0,
      toBefore: 0,
      toAfter: 0,
      meanBurden: 0,
      closerToMean: 'neither',
    };
  }
  if (shift.effectiveMemberSub !== fromSub) {
    return {
      allowed: false,
      reasons: [`${fromMember.personName} no longer holds ${shiftLabel(shift)}.`],
      fromDelta: 0,
      toDelta: 0,
      fromBefore: 0,
      fromAfter: 0,
      toBefore: 0,
      toAfter: 0,
      meanBurden: 0,
      closerToMean: 'neither',
    };
  }

  const fromShiftsAfter = effectiveShifts.filter((s) => s.effectiveMemberSub === fromSub && s.id !== shiftId);
  const toShiftsAfter = effectiveShifts.filter((s) => s.effectiveMemberSub === toSub).concat(shift);

  const hardReasons = [
    ...checkMemberViolations(fromMember, fromShiftsAfter, leaves, dayWeights),
    ...checkMemberViolations(toMember, toShiftsAfter, leaves, dayWeights),
  ]
    .filter((v) => v.hard)
    .map((v) => v.message);

  const ledger = computeBurdenLedger(effectiveShifts, members, dayWeights);
  const meanBurden =
    ledger.length > 0
      ? Math.round((ledger.reduce((a, r) => a + r.adjustedBurden, 0) / ledger.length) * 100) / 100
      : 0;
  const fromRow = ledger.find((r) => r.member.personSub === fromSub)!;
  const toRow = ledger.find((r) => r.member.personSub === toSub)!;
  const w = dayWeights.get(dateKey(shift.day)) ?? defaultDayWeight(shift.day).weight;
  const delta = shiftBurden(shift.slot, shift.role, w);

  const fromBefore = fromRow.adjustedBurden;
  const fromAfter = Math.round((fromBefore - delta) * 100) / 100;
  const toBefore = toRow.adjustedBurden;
  const toAfter = Math.round((toBefore + delta) * 100) / 100;

  const fromDistBefore = Math.abs(fromBefore - meanBurden);
  const fromDistAfter = Math.abs(fromAfter - meanBurden);
  const toDistBefore = Math.abs(toBefore - meanBurden);
  const toDistAfter = Math.abs(toAfter - meanBurden);
  const fromCloser = fromDistAfter < fromDistBefore;
  const toCloser = toDistAfter < toDistBefore;

  const closerToMean = fromCloser && toCloser ? 'both' : fromCloser ? 'from' : toCloser ? 'to' : 'neither';

  return {
    allowed: hardReasons.length === 0,
    reasons: hardReasons,
    fromDelta: -delta,
    toDelta: delta,
    fromBefore,
    fromAfter,
    toBefore,
    toAfter,
    meanBurden,
    closerToMean,
  };
}

/** Rule 5: Running burden ledger with carry-forward nextCarry = -(burden - meanBurden). */
export function computeBurdenLedger(
  effectiveShifts: EffectiveShift[],
  members: Member[],
  dayWeights: Map<string, number>,
): LedgerRow[] {
  const rows = members.map((member) => {
    const mine = effectiveShifts.filter((s) => s.effectiveMemberSub === member.personSub);
    let burden = 0;
    const peakDays = new Set<string>();
    for (const sh of mine) {
      const w = dayWeights.get(dateKey(sh.day)) ?? defaultDayWeight(sh.day).weight;
      burden += shiftBurden(sh.slot, sh.role, w);
      if (w >= PEAK_WEIGHT_THRESHOLD) peakDays.add(dateKey(sh.day));
    }
    burden = Math.round(burden * 100) / 100;
    return {
      member,
      shiftCount: mine.length,
      peakCount: peakDays.size,
      burden,
      adjustedBurden: Math.round((burden - member.carry) * 100) / 100,
      nextCarry: 0,
    };
  });

  const meanBurden =
    rows.length > 0 ? rows.reduce((a, r) => a + r.burden, 0) / rows.length : 0;

  return rows
    .map((r) => ({
      ...r,
      nextCarry: Math.round(-(r.burden - meanBurden) * 100) / 100,
    }))
    .sort((a, b) => b.adjustedBurden - a.adjustedBurden);
}

/** Rule 5: Publishing requires full coverage and no hard-constraint violation. */
export function canPublishRota(
  effectiveShifts: EffectiveShift[],
  members: Member[],
  leaves: Leave[],
  dayWeights: Map<string, number>,
): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const unfilled = effectiveShifts.filter((s) => !s.effectiveMemberSub);
  if (unfilled.length > 0) {
    reasons.push(`${unfilled.length} unfilled shift${unfilled.length === 1 ? '' : 's'} remain.`);
  }
  const hard = checkAllViolations(effectiveShifts, members, leaves, dayWeights).filter((v) => v.hard);
  if (hard.length > 0) {
    reasons.push(`${hard.length} hard constraint violation${hard.length === 1 ? '' : 's'} must be resolved.`);
  }
  return { ok: reasons.length === 0, reasons };
}
