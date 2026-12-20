import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
import { M as MappingAction, d as discordMappings, b as applyMapping } from '../../../../_/discord-admin.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const mapping_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "discord.manage");
  const body = await readValidatedBody(event, MappingAction.parse);
  const db = useDb();
  await runService(() => applyMapping(db, actorOf(auth), body));
  return { mappings: await discordMappings(db) };
});

export { mapping_post as default };
//# sourceMappingURL=mapping.post.mjs.map
