import { d as defineEventHandler, Y as requirePermission, u as useDb, lQ as myAvailability, lR as interviewerView } from '../../nitro/nitro.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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

const index_get = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "member.onboard");
  const db = useDb();
  const [availability, requests] = await Promise.all([myAvailability(db, auth.memberId), interviewerView(db, auth.memberId)]);
  return { availability, ...requests };
});

export { index_get as default };
//# sourceMappingURL=index7.get.mjs.map
