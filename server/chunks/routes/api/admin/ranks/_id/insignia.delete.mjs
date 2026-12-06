import { d as defineEventHandler } from '../../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../../_/auth.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../_/service.mjs';
import { u as useDb } from '../../../../../_/db.mjs';
import { r as removeInsignia } from '../../../../../_/rank-admin.mjs';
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
import '../../../../../_/member-admin.mjs';
import '../../../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../../_/aar.mjs';
import '../../../../../_/rank-times.mjs';
import '../../../../../_/records.mjs';
import '../../../../../_/unlock.mjs';

const insignia_delete = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "ranks.edit");
  await runService(() => removeInsignia(useDb(), actorOf(auth), idParam(event)));
  return { ok: true };
});

export { insignia_delete as default };
//# sourceMappingURL=insignia.delete.mjs.map
