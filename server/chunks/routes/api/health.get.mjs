import { d as defineEventHandler, u as useDb, lJ as jobHealth, iA as setResponseStatus, X as setHeader, lK as uptimeSeconds } from '../../nitro/nitro.mjs';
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
