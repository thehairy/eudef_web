import { d as defineEventHandler, Y as requirePermission, u as useDb, pr as pronouncePlan } from '../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../_/service.mjs';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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

const pronounce_post = defineEventHandler(async (event) => {
  var _a;
  const auth = await requirePermission(event, "promo.direct");
  const db = useDb();
  const r = await runService(() => db.transaction((tx) => pronouncePlan(tx, actorOf(auth), idParam(event), "im Portal")));
  return { text: `Ausgesprochen: ${(_a = r == null ? void 0 : r.to) != null ? _a : ""}.` };
});

export { pronounce_post as default };
//# sourceMappingURL=pronounce.post.mjs.map
