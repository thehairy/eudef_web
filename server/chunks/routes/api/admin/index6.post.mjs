import { d as defineEventHandler, r as readValidatedBody } from '../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../_/auth.mjs';
import { r as runService, a as actorOf } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { z } from 'zod';
import { a as applySanctionAction } from '../../../_/sanction-admin.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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
import 'drizzle-orm';
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../_/aar.mjs';
import '../../../_/rank-times.mjs';
import '../../../_/records.mjs';
import '../../../_/unlock.mjs';

const id = z.number().int().positive();
const n = (max) => z.number().min(0).max(max);
const text = z.string().max(255);
const Action = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("rules.save"),
    rules: z.object({
      stages: z.array(z.object({ n: z.number().int().min(1).max(99), hours: n(999), days: z.number().int().min(0).max(3650) })).min(1).max(20),
      roleStages: z.array(z.object({
        n: z.number().int().min(1).max(99),
        block: z.boolean(),
        blockDays: z.number().int().min(0).max(3650),
        down: z.boolean(),
        downDays: z.number().int().min(0).max(3650),
        downMode: z.enum(["step", "revoke"]),
        scope: z.enum(["role", "area"])
      })).max(20)
    })
  }),
  z.object({
    type: z.literal("matrix.save"),
    matrix: z.object({
      points: z.tuple([n(99), n(99), n(99)]),
      limit: n(999),
      decayDays: z.number().int().min(1).max(3650),
      stageDays: z.number().int().min(1).max(3650),
      escalation: z.number().int().min(1).max(99)
    })
  }),
  z.object({ type: z.literal("alert.save"), alert: z.object({ streak: z.number().int().min(0).max(99), count: z.number().int().min(0).max(99), months: z.number().int().min(0).max(120) }) }),
  z.object({ type: z.literal("offense.create"), name: text }),
  z.object({ type: z.literal("offense.update"), id, name: text, autoSource: z.enum(["training_absence", "drill_absence"]).nullable() }),
  z.object({ type: z.literal("offense.delete"), id }),
  z.object({
    type: z.literal("stage.save"),
    offenseId: id,
    stage: z.number().int().min(1).max(3),
    exists: z.boolean(),
    levelId: id,
    minText: text,
    maxText: text,
    midText: text,
    allowed: z.array(z.string().max(8)).max(30),
    auto: z.array(z.object({ code: z.string().max(8), frac: n(99).optional(), weeks: z.number().int().min(0).max(520).optional(), days: z.number().int().min(0).max(3650).optional() })).max(10)
  }),
  z.object({ type: z.literal("penalty.update"), id, name: z.string().max(128) })
]);
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "sanctions.rules");
  const action = await readValidatedBody(event, Action.parse);
  return runService(() => applySanctionAction(useDb(), actorOf(auth), action));
});

export { index_post as default };
//# sourceMappingURL=index6.post.mjs.map
