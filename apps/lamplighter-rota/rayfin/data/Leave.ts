import { date, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.personSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.personSub),
  exclude: ['personSub', 'rotaId'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.personSub) })
export class Leave {
  @uuid() id!: string;
  @uuid() rotaId!: string;
  @text({ max: 100 }) personSub!: string;
  @date() startsOn!: Date;
  @date() endsOn!: Date;
  @text({ max: 100, optional: true }) note?: string;
}
