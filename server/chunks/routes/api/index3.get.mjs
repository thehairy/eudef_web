import { d as defineEventHandler } from '../../nitro/nitro.mjs';
import { e as requirePermission } from '../../_/auth.mjs';
import { u as useDb } from '../../_/db.mjs';
import { m as myAvailability, i as interviewerView } from '../../_/interviews.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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
import '../../_/member-admin.mjs';
import '../../_/people.mjs';

const index_get = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "member.onboard");
  const db = useDb();
  const [availability, requests] = await Promise.all([myAvailability(db, auth.memberId), interviewerView(db, auth.memberId)]);
  return { availability, ...requests };
});

export { index_get as default };
//# sourceMappingURL=index3.get.mjs.map
