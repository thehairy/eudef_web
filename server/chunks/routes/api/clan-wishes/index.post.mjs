import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, cN as CLAN_WISH, ki as CLAN_WISH_MANUAL_STATUSES } from '../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../_/service.mjs';
import { z } from 'zod';
import { a as clanWishAction } from '../../../_/clan-wishes.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'drizzle-orm';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import 'node:fs/promises';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("vote"), on: z.boolean() }),
  z.object({ action: z.literal("comment"), text: z.string().max(CLAN_WISH.commentMax + 50) }),
  z.object({ action: z.literal("deleteComment"), commentId: z.number().int().positive() }),
  z.object({ action: z.literal("edit"), text: z.string().max(CLAN_WISH.textMax + 50), topic: z.string().max(24).optional(), anonymous: z.boolean().optional() }),
  z.object({ action: z.literal("delete") }),
  z.object({ action: z.literal("manage"), status: z.enum(CLAN_WISH_MANUAL_STATUSES), answer: z.string().max(CLAN_WISH.answerMax + 50) }),
  z.object({ action: z.literal("hide"), reason: z.string().max(CLAN_WISH.reasonMax) }),
  z.object({ action: z.literal("unhide") }),
  z.object({ action: z.literal("merge"), intoId: z.number().int().positive() }),
  z.object({ action: z.literal("ticket"), note: z.string().max(1e3).optional() })
]);
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => clanWishAction(useDb(), viewerOf(auth), idParam(event), body));
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
