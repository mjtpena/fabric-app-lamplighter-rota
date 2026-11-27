import { date, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.fromSub) })
export class Swap {
  @uuid() id!: string;
  @uuid() rotaId!: string;
  @uuid() shiftId!: string;
  @text({ max: 100 }) fromSub!: string;
  @text({ max: 100 }) toSub!: string;
  @date() at!: Date;
}
