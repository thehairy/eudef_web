import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb, aU as UNLOCK_LEVELS } from '../../../../_/db.mjs';
import { z } from 'zod';
import { n as setUnlocks } from '../../../../_/member-admin.mjs';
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
