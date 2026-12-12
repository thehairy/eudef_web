import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, m6 as linkDiscord, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
import { z } from 'zod';
import 'unhead/server';
import '../../../../_/vue.mjs';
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

const Body = z.object({ discordId: z.string().trim().max(32) });
const discord_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.discord");
  const { discordId } = await readValidatedBody(event, Body.parse);
  await runService(() => linkDiscord(useDb(), actorOf(auth), idParam(event), discordId));
  return { ok: true };
});

export { discord_post as default };
//# sourceMappingURL=discord.post.mjs.map
