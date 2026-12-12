import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, n1 as setUnlocks, u as useDb, n2 as UNLOCK_LEVELS } from '../../../../nitro/nitro.mjs';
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

const Body = z.object({
  changes: z.array(z.object({
    roleId: z.number().int().positive(),
    level: z.enum(UNLOCK_LEVELS).nullable()
  })).max(500),
  note: z.string().max(500).default("")
});
const unlock_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.unlock");
  const body = await readValidatedBody(event, Body.parse);
  const changed = await runService(() => setUnlocks(useDb(), actorOf(auth), idParam(event), body.changes, body.note));
  return { changed };
});

export { unlock_post as default };
//# sourceMappingURL=unlock.post.mjs.map
