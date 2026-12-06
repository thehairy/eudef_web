import { d as defineEventHandler, r as readValidatedBody } from '../../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../../_/auth.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../../_/service.mjs';
import { u as useDb } from '../../../../../_/db.mjs';
import { z } from 'zod';
import { f as fixRecord, E as EDITABLE_RECORD_KINDS } from '../../../../../_/records.mjs';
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

const Body = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(EDITABLE_RECORD_KINDS),
  text: z.string().max(4e3)
});
const _recordId__patch = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.recordsEdit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => fixRecord(useDb(), viewerOf(auth), idParam(event), idParam(event, "recordId"), body));
});

export { _recordId__patch as default };
//# sourceMappingURL=_recordId_.patch.mjs.map
