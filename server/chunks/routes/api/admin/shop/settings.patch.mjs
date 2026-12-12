import { d as defineEventHandler, a as readValidatedBody, gb as saveShopSettings, u as useDb } from '../../../../nitro/nitro.mjs';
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

const Body = z.object({
  minRankId: z.number().int().positive().nullable().optional(),
  requireSteam: z.boolean().optional(),
  cartReminderHours: z.number().int().min(0).max(720).optional(),
  renewNoticeDays: z.number().int().min(0).max(60).optional(),
  removalRefund: z.array(z.object({ days: z.number().int().min(0).max(3650), pct: z.number().int().min(0).max(100) })).max(10).optional(),
  requestRounds: z.number().int().min(1).max(20).optional(),
  requestDeadlineDays: z.number().int().min(1).max(90).optional(),
  requestReminderHours: z.number().int().min(0).max(336).optional(),
  giftCreditsMonthly: z.number().int().min(0).max(1e6).optional(),
  giftFeePct: z.number().int().min(0).max(100).optional(),
  giftExpiryDays: z.number().int().min(1).max(90).optional(),
  marketFeePct: z.number().int().min(0).max(100).optional(),
  marketMaxPrice: z.number().int().min(1).max(1e6).optional(),
  marketRules: z.string().max(2e3).optional(),
  marketMediator: z.enum(["shop.purchases", "shop.services", "superuser"]).optional()
});
const settings_patch = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => saveShopSettings(useDb(), actorOf(auth), body));
});

export { settings_patch as default };
//# sourceMappingURL=settings.patch.mjs.map
