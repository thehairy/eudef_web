import { d as defineEventHandler, c as createError, s as setResponseHeader } from '../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, i as idParam, r as runService } from '../../../../../_/service.mjs';
import { u as useDb, s as deletionRequest } from '../../../../../_/db.mjs';
import { p as privacyReport } from '../../../../../_/privacy.mjs';
import { eq } from 'drizzle-orm';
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
import '../../../../../_/auth.mjs';
import '../../../../../_/member-admin.mjs';
import '../../../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../../_/privacy2.mjs';

const report_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  const db = useDb();
  const [r] = await db.select().from(deletionRequest).where(eq(deletionRequest.id, idParam(event)));
  if (!r || r.status !== "open" || !r.memberId) throw createError({ statusCode: 404, statusMessage: "Kein offener L\xF6schauftrag" });
  setResponseHeader(event, "Cache-Control", "no-store");
  return runService(() => privacyReport(db, r.memberId));
});

export { report_get as default };
//# sourceMappingURL=report.get.mjs.map
