import { d as defineEventHandler } from '../../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../../_/auth.mjs';
import { u as useDb } from '../../../../../_/db.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../_/service.mjs';
import { aM as pronouncePlan } from '../../../../../_/aar.mjs';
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

const pronounce_post = defineEventHandler(async (event) => {
  var _a;
  const auth = await requirePermission(event, "promo.direct");
  const db = useDb();
  const r = await runService(() => db.transaction((tx) => pronouncePlan(tx, actorOf(auth), idParam(event), "im Portal")));
  return { text: `Ausgesprochen: ${(_a = r == null ? void 0 : r.to) != null ? _a : ""}.` };
});

export { pronounce_post as default };
//# sourceMappingURL=pronounce.post.mjs.map
