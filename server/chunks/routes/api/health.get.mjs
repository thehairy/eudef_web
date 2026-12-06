import { d as defineEventHandler, l as setResponseStatus, k as setHeader } from '../../nitro/nitro.mjs';
import { j as jobHealth, a as uptimeSeconds } from '../../_/jobs.mjs';
import { u as useDb } from '../../_/db.mjs';
import { sql } from 'drizzle-orm';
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
import '../../_/auth.mjs';
import '../../_/interviews.mjs';
import '../../_/member-admin.mjs';
import '../../_/people.mjs';
import '../../_/mission-actions.mjs';
import '../../_/aar.mjs';
import '../../_/rank-times.mjs';
import '../../_/records.mjs';
import '../../_/unlock.mjs';
import '../../_/briefing.mjs';
import '../../_/privacy.mjs';
import '../../_/privacy2.mjs';
import 'drizzle-orm/mysql-core';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';

const health_get = defineEventHandler(async (event) => {
  let database = "ok";
  let jobs = [];
  try {
    await useDb().execute(sql`SELECT 1`);
    jobs = await jobHealth();
  } catch {
    database = "error";
  }
  const status = database === "error" ? "error" : jobs.some((j) => j.stale) ? "degraded" : "ok";
  if (status !== "ok") setResponseStatus(event, 503);
  setHeader(event, "cache-control", "no-store");
  return { status, database, uptime: uptimeSeconds(), jobs };
});

export { health_get as default };
//# sourceMappingURL=health.get.mjs.map
