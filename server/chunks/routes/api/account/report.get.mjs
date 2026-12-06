import { d as defineEventHandler, s as setResponseHeader } from '../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../_/auth.mjs';
import { r as runService } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { p as privacyReport } from '../../../_/privacy.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../_/privacy2.mjs';

const report_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event, ["member", "discharged"]);
  setResponseHeader(event, "Cache-Control", "no-store");
  return runService(() => privacyReport(useDb(), auth.memberId));
});

export { report_get as default };
//# sourceMappingURL=report.get.mjs.map
