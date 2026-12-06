import { d as defineEventHandler } from '../../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../../_/auth.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../../_/service.mjs';
import { u as useDb } from '../../../../../_/db.mjs';
import { b as deleteRecord } from '../../../../../_/records.mjs';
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

const _recordId__delete = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.recordsEdit");
  await runService(() => deleteRecord(useDb(), viewerOf(auth), idParam(event), idParam(event, "recordId")));
  return { ok: true };
});

export { _recordId__delete as default };
//# sourceMappingURL=_recordId_.delete.mjs.map
