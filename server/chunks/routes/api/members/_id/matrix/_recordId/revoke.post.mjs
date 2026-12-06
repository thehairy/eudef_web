import { d as defineEventHandler } from '../../../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../../../_/auth.mjs';
import { u as useDb } from '../../../../../../_/db.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../../../_/service.mjs';
import { a8 as revokeOffense } from '../../../../../../_/aar.mjs';
import 'unhead/server';
import '../../../../../../_/vue.mjs';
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
import '../../../../../../_/member-admin.mjs';
import '../../../../../../_/people.mjs';
import '../../../../../../_/rank-times.mjs';
import '../../../../../../_/records.mjs';
import '../../../../../../_/unlock.mjs';

const revoke_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.sanctions");
  const db = useDb();
  await runService(() => db.transaction((tx) => revokeOffense(tx, viewerOf(auth), idParam(event), idParam(event, "recordId"))));
  return { ok: true };
});

export { revoke_post as default };
//# sourceMappingURL=revoke.post.mjs.map
