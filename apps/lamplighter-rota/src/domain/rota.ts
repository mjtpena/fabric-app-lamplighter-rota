import type { DataStore } from '@x10/shared/data';

export class RuleError extends Error {
  readonly category = 'validation';
  constructor(message: string) {
    super(message);
    this.name = 'RuleError';
  }
}

export class PermissionError extends Error {
  readonly category = 'permission';
  constructor(message: string) {
    super(message);
    this.name = 'PermissionError';
  }
}

import type { HolidayDay, Leave, Member, Rota, Schema, Shift, Swap, SwapReply } from '../model';
import {
  buildDayWeightMap,
  canPublishRota,
  checkAllViolations,
  computeBurdenLedger,
  evaluateSwap,
  resolveEffectiveShifts,
  solveRota,
  type EffectiveShift,
  type LedgerRow,
  type SolveResult,
  type Violation,
} from './rules';

export interface RotaState {
  rota: Rota | null;
  members: Member[];
  days: HolidayDay[];
  shifts: Shift[];
  effectiveShifts: EffectiveShift[];
  leaves: Leave[];
  swaps: Swap[];
  replies: SwapReply[];
  dayWeights: Map<string, number>;
  violations: Violation[];
  ledger: LedgerRow[];
}

export async function loadRotaState(store: DataStore<Schema>): Promise<RotaState> {
  const [rotas, members, days, shifts, leaves, swaps, replies] = await Promise.all([
    store.repo('Rota').list(),
    store.repo('Member').list(),
    store.repo('HolidayDay').list(),
    store.repo('Shift').list(),
    store.repo('Leave').list(),
    store.repo('Swap').list(),
    store.repo('SwapReply').list(),
  ]);

  const rota = rotas[0] ?? null;
  const sortedDays = [...days].sort((a, b) => a.day.localeCompare(b.day));
  const sortedShifts = [...shifts].sort(
    (a, b) => a.day.localeCompare(b.day) || a.slot.localeCompare(b.slot) || a.role.localeCompare(b.role),
  );
  const effectiveShifts = resolveEffectiveShifts(sortedShifts, swaps, replies);
  const dayWeights = buildDayWeightMap(sortedDays);
  const violations = checkAllViolations(effectiveShifts, members, leaves, dayWeights);
  const ledger = computeBurdenLedger(effectiveShifts, members, dayWeights);

  return {
    rota,
    members,
    days: sortedDays,
    shifts: sortedShifts,
    effectiveShifts,
    leaves,
    swaps: [...swaps].sort((a, b) => b.at.localeCompare(a.at)),
    replies,
    dayWeights,
    violations,
    ledger,
  };
}

export async function offerSwap(
  store: DataStore<Schema>,
  state: RotaState,
  actorSub: string,
  shiftId: string,
  toSub: string,
): Promise<Swap> {
  if (!state.rota) throw new RuleError('No active rota.');
  const check = evaluateSwap(
    shiftId,
    actorSub,
    toSub,
    state.effectiveShifts,
    state.members,
    state.leaves,
    state.dayWeights,
  );
  if (!check.allowed) {
    throw new RuleError(check.reasons.join(' '));
  }
  return store.repo('Swap').create({
    rotaId: state.rota.id,
    shiftId,
    fromSub: actorSub,
    toSub,
    at: new Date().toISOString(),
  });
}

export async function replyToSwap(
  store: DataStore<Schema>,
  state: RotaState,
  actorSub: string,
  swapId: string,
  accept: boolean,
): Promise<SwapReply> {
  if (!state.rota) throw new RuleError('No active rota.');
  const swap = state.swaps.find((s) => s.id === swapId);
  if (!swap) throw new RuleError('Swap offer not found.');
  if (swap.toSub !== actorSub) {
    throw new PermissionError('Only the recipient of a swap offer can reply to it.');
  }
  if (state.replies.some((r) => r.swapId === swapId)) {
    throw new RuleError('This swap offer has already been answered.');
  }
  if (accept) {
    const check = evaluateSwap(
      swap.shiftId,
      swap.fromSub,
      swap.toSub,
      state.effectiveShifts,
      state.members,
      state.leaves,
      state.dayWeights,
    );
    if (!check.allowed) {
      throw new RuleError(`Cannot accept swap: ${check.reasons.join(' ')}`);
    }
  }
  return store.repo('SwapReply').create({
    swapId,
    rotaId: state.rota.id,
    replierSub: actorSub,
    accept,
    at: new Date().toISOString(),
  });
}

export async function addLeave(
  store: DataStore<Schema>,
  state: RotaState,
  actorSub: string,
  startsOn: string,
  endsOn: string,
  note: string,
): Promise<Leave> {
  if (!state.rota) throw new RuleError('No active rota.');
  if (!startsOn || !endsOn) throw new RuleError('Both start and end dates are required.');
  if (endsOn < startsOn) throw new RuleError('End date cannot be before start date.');
  return store.repo('Leave').create({
    rotaId: state.rota.id,
    personSub: actorSub,
    startsOn: startsOn.length === 10 ? `${startsOn}T00:00:00.000Z` : startsOn,
    endsOn: endsOn.length === 10 ? `${endsOn}T00:00:00.000Z` : endsOn,
    note: note.trim() || null,
  });
}

export async function deleteLeave(
  store: DataStore<Schema>,
  actorSub: string,
  leave: Leave,
): Promise<void> {
  if (leave.personSub !== actorSub) {
    throw new PermissionError('You can only remove your own leave entries.');
  }
  await store.repo('Leave').remove(leave.id);
}

export async function updateDayWeight(
  store: DataStore<Schema>,
  state: RotaState,
  isAdmin: boolean,
  dayId: string,
  weight: number,
  label: string,
): Promise<void> {
  if (!isAdmin) throw new PermissionError('Only the rota manager can edit day weights.');
  if (!state.rota) throw new RuleError('No active rota.');
  if (Number.isNaN(weight) || weight < 0.5 || weight > 10) {
    throw new RuleError('Day weight must be between 0.5 and 10.');
  }
  await store.repo('HolidayDay').update(dayId, {
    weight: Math.round(weight * 10) / 10,
    label: label.trim() || 'Holiday',
  });
}

export async function assignShift(
  store: DataStore<Schema>,
  isAdmin: boolean,
  shiftId: string,
  memberSub: string | null,
): Promise<void> {
  if (!isAdmin) throw new PermissionError('Only the rota manager can directly assign shifts.');
  await store.repo('Shift').update(shiftId, { memberSub });
}

export async function runRotaSolver(
  store: DataStore<Schema>,
  state: RotaState,
  isAdmin: boolean,
  seedNum: number,
  clearExisting = false,
): Promise<SolveResult> {
  if (!isAdmin) throw new PermissionError('Only the rota manager can run the solver.');
  const inputShifts = clearExisting
    ? state.shifts.map((s) => ({ ...s, memberSub: null }))
    : state.shifts;
  const result = solveRota(inputShifts, state.members, state.leaves, state.dayWeights, seedNum);
  const repo = store.repo('Shift');
  for (const sh of state.shifts) {
    const nextSub = result.assignments.get(sh.id) ?? null;
    if (nextSub !== sh.memberSub) {
      await repo.update(sh.id, { memberSub: nextSub });
    }
  }
  return result;
}

export async function publishRota(
  store: DataStore<Schema>,
  state: RotaState,
  isAdmin: boolean,
): Promise<void> {
  if (!isAdmin) throw new PermissionError('Only the rota manager can publish the rota.');
  if (!state.rota) throw new RuleError('No active rota.');
  const check = canPublishRota(state.effectiveShifts, state.members, state.leaves, state.dayWeights);
  if (!check.ok) {
    throw new RuleError(check.reasons.join(' '));
  }
  await store.repo('Rota').update(state.rota.id, { status: 'published' });
}
