import { d as defineEventHandler, r as readValidatedBody } from '../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../_/auth.mjs';
import { r as runService, a as actorOf } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { z } from 'zod';
import { b as applyRankAction } from '../../../_/rank-admin.mjs';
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
const dir = z.union([z.literal(-1), z.literal(1)]);
const h = z.number().min(0).max(1e5);
const days = z.number().int().min(0).max(36500).nullable();
const Action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("rank.create"), trackId: id, name: z.string().max(64) }),
  z.object({
    type: z.literal("rank.update"),
    id,
    name: z.string().max(64),
    abbr: z.string().max(16),
    groupId: id,
    kiHours: h,
    kiTotalHours: h,
    leadHours: h,
    platoonLeadHours: h,
    missionSupportHours: h,
    minTimeFactor: z.number().min(0).max(1).nullable(),
    fixedMinDays: days,
    fixedRegularDays: days,
    appointment: z.boolean(),
    func: z.string().max(128),
    note: z.string().max(255),
    extraRequirement: z.string().max(255)
  }),
  z.object({ type: z.literal("rank.move"), id, dir }),
  z.object({ type: z.literal("rank.delete"), id }),
  z.object({ type: z.literal("group.move"), id, dir })
]);
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "ranks.edit");
  const action = await readValidatedBody(event, Action.parse);
  return runService(() => applyRankAction(useDb(), actorOf(auth), action));
});

export { index_post as default };
//# sourceMappingURL=index4.post.mjs.map
