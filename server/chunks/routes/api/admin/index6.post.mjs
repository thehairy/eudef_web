import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, cN as CLAN_WISH, cV as CLAN_WISH_LIMITS } from '../../../nitro/nitro.mjs';
import { a as actorOf } from '../../../_/service.mjs';
import { z } from 'zod';
import { s as saveClanWishSettings } from '../../../_/clan-wishes.mjs';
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

const Body = z.object({
  comments: z.boolean(),
  anonymous: z.boolean(),
  perDay: z.number().int().min(CLAN_WISH_LIMITS.perDay[0]).max(CLAN_WISH_LIMITS.perDay[1]),
  topics: z.array(z.object({ id: z.string().max(24).default(""), name: z.string().trim().min(1).max(CLAN_WISH.topicMax) })).max(CLAN_WISH.topicsMax)
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "wishes.clan");
  const body = await readValidatedBody(event, Body.parse);
  return { settings: await saveClanWishSettings(useDb(), actorOf(auth), body) };
});

export { index_post as default };
//# sourceMappingURL=index6.post.mjs.map
