import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, mQ as fixRecord, u as useDb, mn as EDITABLE_RECORD_KINDS } from '../../../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../../_/service.mjs';
import { z } from 'zod';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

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
