import { d as defineEventHandler, a as readValidatedBody, cX as saveDepositSettings, u as useDb, cY as DEPOSIT_LIMITS, cZ as DEPOSIT_SOURCES, c_ as DEPOSIT_EARLY } from '../../../../nitro/nitro.mjs';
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

const amount = z.number().int().min(0).max(DEPOSIT_LIMITS.amount);
const factor = z.number().min(0).max(DEPOSIT_LIMITS.factor);
const Body = z.object({
  enabled: z.boolean(),
  minAmount: z.number().int().min(1).max(DEPOSIT_LIMITS.amount),
  maxTotal: amount,
  maxCount: z.number().int().min(0).max(DEPOSIT_LIMITS.count),
  early: z.enum(DEPOSIT_EARLY),
  earlyFeePct: z.number().min(0).max(100),
  allowRenew: z.boolean(),
  tiers: z.array(z.object({ days: z.number().int().min(1).max(DEPOSIT_LIMITS.days), pct: z.number().min(0).max(DEPOSIT_LIMITS.pct) })).max(DEPOSIT_LIMITS.tiers),
  link: z.object({
    source: z.enum(DEPOSIT_SOURCES),
    direction: z.enum(["up", "down"]),
    strength: z.number().int().min(0).max(DEPOSIT_LIMITS.strength),
    min: factor,
    max: factor,
    excludeFromIndex: z.boolean()
  })
});
const index_patch = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => saveDepositSettings(useDb(), actorOf(auth), body));
});

export { index_patch as default };
//# sourceMappingURL=index.patch.mjs.map
