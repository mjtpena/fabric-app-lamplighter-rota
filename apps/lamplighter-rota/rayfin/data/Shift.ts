import { date, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

export type ShiftSlot = 'day' | 'evening' | 'night';
export type ShiftRole = 'primary' | 'secondary';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.managerSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.managerSub),
  exclude: ['managerSub', 'rotaId'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.managerSub) })
export class Shift {
  @uuid() id!: string;
  @uuid() rotaId!: string;
  @text({ max: 100 }) managerSub!: string;
  @date() day!: Date;
  @set('day', 'evening', 'night') slot!: ShiftSlot;
  @set('primary', 'secondary') role!: ShiftRole;
  @text({ max: 100, optional: true }) memberSub?: string;
}
