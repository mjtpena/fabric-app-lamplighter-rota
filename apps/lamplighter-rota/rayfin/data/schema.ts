import { AppMarker } from './AppMarker.js';
import { HolidayDay } from './HolidayDay.js';
import { Leave } from './Leave.js';
import { Member } from './Member.js';
import { Person } from './Person.js';
import { Rota } from './Rota.js';
import { Shift } from './Shift.js';
import { Swap } from './Swap.js';
import { SwapReply } from './SwapReply.js';

export type AppSchema = {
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

export const schema = [Person, AppMarker, Rota, Member, Leave, HolidayDay, Shift, Swap, SwapReply];
