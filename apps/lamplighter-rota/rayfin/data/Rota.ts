import { date, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

export type RotaStatus = 'draft' | 'published';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.managerSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.managerSub),
  exclude: ['managerSub'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.managerSub) })
export class Rota {
  @uuid() id!: string;
  @text({ min: 3, max: 60 }) name!: string;
  @text({ min: 1, max: 40 }) team!: string;
  @date() startsOn!: Date;
  @date() endsOn!: Date;
  @text({ max: 100 }) managerSub!: string;
  @set('draft', 'published') status!: RotaStatus;
}
