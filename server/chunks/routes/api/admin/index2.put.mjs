import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, a1 as saveAarCredit, u as useDb } from '../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../_/service.mjs';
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

const Body = z.object({
  active: z.boolean(),
  tiers: z.array(z.object({ days: z.number().int().min(1).max(365), percent: z.number().int().min(0).max(100) })).min(1).max(10),
  final: z.number().int().min(0).max(100)
});
const index_put = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "aar.questions");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => saveAarCredit(useDb(), actorOf(auth), { ...body, since: null }));
});

export { index_put as default };
//# sourceMappingURL=index2.put.mjs.map
