import { d as defineEventHandler, r as requireMember, B as getValidatedQuery, pj as aarStatistics, u as useDb, pk as STAT_RANGES } from '../../../nitro/nitro.mjs';
import { z } from 'zod';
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

const Query = z.object({
  type: z.enum(["main_event", "off_duty", "drill", "training"]).default("main_event"),
  range: z.enum(Object.keys(STAT_RANGES)).default("12m")
});
const stats_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const q = await getValidatedQuery(event, Query.parse);
  return aarStatistics(useDb(), { ...q, seeRestricted: auth.permissions.includes("feedback.view") });
});

export { stats_get as default };
//# sourceMappingURL=stats.get.mjs.map
