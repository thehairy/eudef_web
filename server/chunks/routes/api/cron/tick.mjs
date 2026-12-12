import { d as defineEventHandler, iy as assertMethod, bI as useRuntimeConfig, G as createError, i3 as getHeader, bj as getQuery, X as setHeader, iz as runTick, gk as useJobContext, iA as setResponseStatus } from '../../../nitro/nitro.mjs';
import { timingSafeEqual, createHash } from 'node:crypto';
import 'unhead/server';
import '../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'drizzle-orm';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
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

const digest = (v) => createHash("sha256").update(v).digest();
const tick = defineEventHandler(async (event) => {
  var _a, _b;
  assertMethod(event, ["GET", "POST"]);
  const secret = String((_a = useRuntimeConfig().cronSecret) != null ? _a : "");
  if (!secret) throw createError({ statusCode: 404 });
  const header = (_b = getHeader(event, "authorization")) != null ? _b : "";
  const query = getQuery(event).key;
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : typeof query === "string" ? query.trim() : "";
  if (!token || !timingSafeEqual(digest(token), digest(secret))) throw createError({ statusCode: 401 });
  setHeader(event, "cache-control", "no-store");
  const jobs = await runTick(await useJobContext(), "cron");
  const failed = jobs.filter((j) => j.status === "error");
  if (failed.length) setResponseStatus(event, 500);
  return { jobs: jobs.map((j) => ({ name: j.name, status: j.status, ...j.status === "error" ? { error: j.error } : {} })) };
});

export { tick as default };
//# sourceMappingURL=tick.mjs.map
