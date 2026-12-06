import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { aq as resetCounter } from '../../../../_/aar.mjs';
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
import '../../../../_/member-admin.mjs';
import '../../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../_/rank-times.mjs';
import '../../../../_/records.mjs';
import '../../../../_/unlock.mjs';

const Body = z.object({ lift: z.boolean().default(false) });
const sanctionReset_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.sanction");
  const body = await readValidatedBody(event, Body.parse);
  await runService(() => resetCounter(useDb(), viewerOf(auth), idParam(event), body.lift));
  return { ok: true };
});

export { sanctionReset_post as default };
//# sourceMappingURL=sanction-reset.post.mjs.map
