import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, cN as CLAN_WISH } from '../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../_/service.mjs';
import { z } from 'zod';
import { d as createClanWish } from '../../_/clan-wishes.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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
  text: z.string().max(CLAN_WISH.textMax + 50),
  topic: z.string().max(24).default(""),
  anonymous: z.boolean().default(false)
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => createClanWish(useDb(), actorOf(auth), body));
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
