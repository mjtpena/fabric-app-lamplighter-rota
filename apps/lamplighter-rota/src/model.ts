import type { EntityDefs } from '@x10/shared/data';
import { AppMarkerDef, PersonDef, type AppMarker, type Person } from '@x10/shared/identity';

export const limits = {
  rotaName: { min: 3, max: 60 },
  team: { min: 1, max: 40 },
  personName: { min: 1, max: 100 },
  leaveNote: { max: 100 },
  dayLabel: { min: 1, max: 40 },
} as const;

export type RotaStatus = 'draft' | 'published';
export type MemberLevel = 'primary' | 'secondary';
export type ShiftSlot = 'day' | 'evening' | 'night';
export type ShiftRole = 'primary' | 'secondary';

export interface Rota {
  id: string;
  name: string;
  team: string;
  startsOn: string;
  endsOn: string;
  managerSub: string;
  status: RotaStatus;
}

export interface Member {
  id: string;
  rotaId: string;
  managerSub: string;
  personSub: string;
  personName: string;
  level: MemberLevel;
  carry: number;
}

export interface Leave {
  id: string;
  rotaId: string;
  personSub: string;
  startsOn: string;
  endsOn: string;
  note: string | null;
}

export interface HolidayDay {
  id: string;
  rotaId: string;
  managerSub: string;
  day: string;
  weight: number;
  label: string;
}

export interface Shift {
  id: string;
  rotaId: string;
  managerSub: string;
  day: string;
  slot: ShiftSlot;
  role: ShiftRole;
  memberSub: string | null;
}

export interface Swap {
  id: string;
  rotaId: string;
  shiftId: string;
  fromSub: string;
  toSub: string;
  at: string;
}

export interface SwapReply {
  id: string;
  swapId: string;
  rotaId: string;
  replierSub: string;
  accept: boolean;
  at: string;
}

export type Schema = {
  Person: Person;
  AppMarker: AppMarker;
  Rota: Rota;
  Member: Member;
  Leave: Leave;
  HolidayDay: HolidayDay;
  Shift: Shift;
  Swap: Swap;
  SwapReply: SwapReply;
};

export const defs: EntityDefs<Schema> = {
  Person: PersonDef,
  AppMarker: AppMarkerDef,
  Rota: {
    name: 'Rota',
    fields: {
      id: 'uuid',
      name: 'text',
      team: 'text',
      startsOn: 'date',
      endsOn: 'date',
      managerSub: 'text',
      status: 'text',
    },
  },
  Member: {
    name: 'Member',
    fields: {
      id: 'uuid',
      rotaId: 'uuid',
      managerSub: 'text',
      personSub: 'text',
      personName: 'text',
      level: 'text',
      carry: 'decimal',
    },
  },
  Leave: {
    name: 'Leave',
    fields: {
      id: 'uuid',
      rotaId: 'uuid',
      personSub: 'text',
      startsOn: 'date',
      endsOn: 'date',
      note: 'text',
    },
  },
  HolidayDay: {
    name: 'HolidayDay',
    fields: {
      id: 'uuid',
      rotaId: 'uuid',
      managerSub: 'text',
      day: 'date',
      weight: 'decimal',
      label: 'text',
    },
  },
  Shift: {
    name: 'Shift',
    fields: {
      id: 'uuid',
      rotaId: 'uuid',
      managerSub: 'text',
      day: 'date',
      slot: 'text',
      role: 'text',
      memberSub: 'text',
    },
  },
  Swap: {
    name: 'Swap',
    fields: {
      id: 'uuid',
      rotaId: 'uuid',
      shiftId: 'uuid',
      fromSub: 'text',
      toSub: 'text',
      at: 'date',
    },
  },
  SwapReply: {
    name: 'SwapReply',
    fields: {
      id: 'uuid',
      swapId: 'uuid',
      rotaId: 'uuid',
      replierSub: 'text',
      accept: 'bool',
      at: 'date',
    },
  },
};
