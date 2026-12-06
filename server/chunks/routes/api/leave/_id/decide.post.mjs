import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { a as decideLeave } from '../../../../_/member-admin.mjs';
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

const Body = z.object({ approve: z.boolean() });
const decide_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.leave");
  const { approve } = await readValidatedBody(event, Body.parse);
  await runService(() => decideLeave(useDb(), actorOf(auth), idParam(event), approve));
  return { ok: true };
});

export { decide_post as default };
//# sourceMappingURL=decide.post.mjs.map
