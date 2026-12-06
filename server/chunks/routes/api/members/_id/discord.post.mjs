import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { l as linkDiscord } from '../../../../_/member-admin.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import '@iconify/utils';
import 'consola';
import 'drizzle-orm';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../_/people.mjs';

const Body = z.object({ discordId: z.string().trim().max(32) });
const discord_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.discord");
  const { discordId } = await readValidatedBody(event, Body.parse);
  await runService(() => linkDiscord(useDb(), actorOf(auth), idParam(event), discordId));
  return { ok: true };
});

export { discord_post as default };
//# sourceMappingURL=discord.post.mjs.map
