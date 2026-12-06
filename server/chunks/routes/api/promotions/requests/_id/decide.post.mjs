import { d as defineEventHandler, r as readValidatedBody } from '../../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../../_/auth.mjs';
import { u as useDb } from '../../../../../_/db.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../_/service.mjs';
import { z } from 'zod';
import { aO as decidePromotion } from '../../../../../_/aar.mjs';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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
import '../../../../../_/member-admin.mjs';
import '../../../../../_/people.mjs';
import '../../../../../_/rank-times.mjs';
import '../../../../../_/records.mjs';
import '../../../../../_/unlock.mjs';

const Body = z.object({ approve: z.boolean(), reason: z.string().max(512).default("") });
const decide_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "promo.approve");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  await runService(() => db.transaction((tx) => decidePromotion(tx, actorOf(auth), idParam(event), body.approve, body.reason)));
  return { ok: true };
});

export { decide_post as default };
//# sourceMappingURL=decide.post.mjs.map
