import { d as defineEventHandler, a as readValidatedBody, dh as saveCreditsSettings, u as useDb, di as CREDIT_LIMITS, db as CREDIT_EVENT_TYPES, dj as RANK_BONUS_BASES, dk as CREDIT_SWITCHES } from '../../../../nitro/nitro.mjs';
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

const amount = z.number().int().min(0).max(1e5);
const perType = (t) => z.object(Object.fromEntries(CREDIT_EVENT_TYPES.map((k) => [k, t])));
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Config = z.object({
  sources: z.object(Object.fromEntries(CREDIT_SWITCHES.map((k) => [k, z.boolean()]))),
  types: perType(z.boolean()),
  rates: perType(z.number().int().min(0).max(1e3)),
  roleBonus: z.array(z.object({
    kind: z.enum(["role", "builder", "zeus"]),
    roleId: z.number().int().positive().nullable(),
    mode: z.enum(["pct", "fixed"]),
    value: z.number().int().min(0).max(1e5)
  })).max(50),
  streak: perType(z.object({ n: z.number().int().min(0).max(100), amount })),
  promotion: z.object({
    default: amount,
    ranks: z.record(z.string().regex(/^\d+$/), amount),
    bonus: z.object({
      steps: z.array(z.object({ rankIds: z.array(z.number().int().positive()).min(1, "Jede Stufe des Rang-Zuschlags braucht mindestens einen Rang.").max(200), pct: z.number().int().min(0).max(1e3) })).max(50),
      stack: z.enum(["max", "sum"]),
      applies: z.object(Object.fromEntries(RANK_BONUS_BASES.map((k) => [k, z.boolean()])))
    })
  }),
  amounts: z.object({ aar: amount, feedback: amount, review: amount }),
  events: z.array(z.object({
    id: z.string().min(1).max(32),
    title: z.string().trim().min(1, "Jedes globale Event braucht einen Titel.").max(80),
    from: day,
    to: day,
    factor: z.number().int().min(101, "Der Faktor muss \xFCber 100 % liegen.").max(1e3),
    types: z.array(z.enum(CREDIT_EVENT_TYPES)).max(4)
  })).max(100),
  slotFee: perType(amount)
});
const Body = z.object({
  enabled: z.boolean().optional(),
  currency: z.string().trim().min(1).max(24).optional(),
  minRankId: z.number().int().positive().nullable().optional(),
  slotHoldDays: z.number().int().min(1).max(CREDIT_LIMITS.slotHoldDays).optional(),
  config: Config.optional()
});
const settings_patch = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => saveCreditsSettings(useDb(), actorOf(auth), body));
});

export { settings_patch as default };
//# sourceMappingURL=settings.patch.mjs.map
