import { date, decimal, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.managerSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.managerSub),
  exclude: ['managerSub', 'rotaId'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.managerSub) })
export class HolidayDay {
  @uuid() id!: string;
  @uuid() rotaId!: string;
  @text({ max: 100 }) managerSub!: string;
  @date() day!: Date;
  @decimal() weight!: number;
  @text({ min: 1, max: 40 }) label!: string;
}
