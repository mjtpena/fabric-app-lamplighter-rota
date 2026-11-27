import { boolean, date, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.replierSub) })
export class SwapReply {
  @uuid() id!: string;
  @uuid() swapId!: string;
  @uuid() rotaId!: string;
  @text({ max: 100 }) replierSub!: string;
  @boolean() accept!: boolean;
  @date() at!: Date;
}
