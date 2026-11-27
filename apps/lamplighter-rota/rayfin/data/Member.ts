import { decimal, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

export type MemberLevel = 'primary' | 'secondary';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.managerSub) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.managerSub),
  exclude: ['managerSub', 'rotaId'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.managerSub) })
export class Member {
  @uuid() id!: string;
  @uuid() rotaId!: string;
  @text({ max: 100 }) managerSub!: string;
  @text({ max: 100 }) personSub!: string;
  @text({ min: 1, max: 100 }) personName!: string;
  @set('primary', 'secondary') level!: MemberLevel;
  @decimal() carry!: number;
}
