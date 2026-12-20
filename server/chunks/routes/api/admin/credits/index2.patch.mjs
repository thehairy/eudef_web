import { d as defineEventHandler, a as readValidatedBody, d6 as saveRegulators, u as useDb, d7 as REGULATOR_LIMITS } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import 'unhead/server';
import '../../../../_/vue.mjs';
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

const pct = z.number().min(0).max(REGULATOR_LIMITS.pct);
const amount = z.number().int().min(0).max(REGULATOR_LIMITS.amount);
const Body = z.object({
  decay: z.object({ enabled: z.boolean(), pct, allowance: amount }).optional(),
  interest: z.object({ enabled: z.boolean(), pct, maxBalance: amount, cap: amount }).optional(),
  index: z.object({ productId: z.number().int().positive().nullable() }).optional(),
  autoPrice: z.object({ enabled: z.boolean(), maxStepPct: z.number().int().min(0).max(REGULATOR_LIMITS.step), roundTo: z.number().int().min(1).max(REGULATOR_LIMITS.roundTo) }).optional(),
  rebase: z.boolean().optional()
});
const index_patch = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => saveRegulators(useDb(), actorOf(auth), body));
});

export { index_patch as default };
//# sourceMappingURL=index2.patch.mjs.map
