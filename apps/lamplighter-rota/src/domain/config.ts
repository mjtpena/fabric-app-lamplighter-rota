import type { ShiftRole, ShiftSlot } from '../model';

export const SLOT_HOURS: Record<ShiftSlot, number> = {
  day: 8,
  evening: 6,
  night: 10,
};

export const SLOT_FACTOR: Record<ShiftSlot, number> = {
  day: 1.0,
  evening: 1.2,
  night: 1.5,
};

export const ROLE_FACTOR: Record<ShiftRole, number> = {
  primary: 1.0,
  secondary: 0.4,
};

/** Start hour (0-23 UTC) for each slot on its calendar day. */
export const SLOT_START_HOUR: Record<ShiftSlot, number> = {
  day: 8,
  evening: 16,
  night: 22,
};

export const MIN_REST_H = 11;
export const MAX_CONSECUTIVE_DAYS = 4;
export const PEAK_WEIGHT_THRESHOLD = 3.0;
export const SOLVER_MAX_ITERATIONS = 2000;

export const HOLIDAY_WEIGHTS: Record<string, { weight: number; label: string }> = {
  '12-24': { weight: 3.0, label: 'Christmas Eve' },
  '12-25': { weight: 4.0, label: 'Christmas Day' },
  '12-26': { weight: 3.0, label: 'Boxing Day' },
  '12-31': { weight: 3.5, label: "New Year's Eve" },
  '01-01': { weight: 3.5, label: "New Year's Day" },
};

export const WEEKEND_WEIGHT = 1.5;
export const WEEKDAY_WEIGHT = 1.0;

export const SLOTS: ShiftSlot[] = ['day', 'evening', 'night'];
export const ROLES: ShiftRole[] = ['primary', 'secondary'];
