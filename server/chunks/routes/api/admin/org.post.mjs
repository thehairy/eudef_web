import { d as defineEventHandler, r as readValidatedBody } from '../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../_/auth.mjs';
import { r as runService, a as actorOf } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { z } from 'zod';
import { a as applyOrgAction } from '../../../_/org-admin.mjs';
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
import '../../../_/rights.mjs';

const id = z.number().int().positive();
const dir = z.union([z.literal(-1), z.literal(1)]);
const name = z.string().max(128);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Farbe als #RRGGBB").nullable();
const Action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("department.create"), name, code: z.string().max(8), staffCode: z.string().max(8) }),
  z.object({ type: z.literal("department.update"), id, name, code: z.string().max(8), staffCode: z.string().max(8), echelon: z.string().max(8).nullable() }),
  z.object({ type: z.literal("department.lead"), id, postIds: z.array(id).max(20) }),
  z.object({ type: z.literal("department.move"), id, dir }),
  z.object({ type: z.literal("department.delete"), id }),
  z.object({ type: z.literal("section.create"), departmentId: id, name }),
  z.object({ type: z.literal("section.update"), id, name }),
  z.object({ type: z.literal("section.move"), id, dir }),
  z.object({ type: z.literal("section.delete"), id }),
  z.object({ type: z.literal("unit.create"), name, color, reserve: z.boolean().optional() }),
  z.object({ type: z.literal("unit.update"), id, name, color }),
  z.object({ type: z.literal("unit.lead"), id, memberIds: z.array(id).max(20), confirm: z.boolean().optional() }),
  z.object({ type: z.literal("unit.move"), id, dir }),
  z.object({ type: z.literal("unit.delete"), id }),
  z.object({ type: z.literal("post.create"), name: z.string().max(64) }),
  z.object({
    type: z.literal("post.update"),
    id,
    name: z.string().max(64),
    departmentId: id.nullable(),
    sectionId: id.nullable(),
    title: z.string().max(128),
    target: z.number().int().min(0).max(99),
    minRankId: id.nullable(),
    careerIds: z.array(id).max(20)
  }),
  z.object({ type: z.literal("post.holders"), id, memberIds: z.array(id).max(100), confirm: z.boolean().optional() }),
  z.object({ type: z.literal("post.move"), id, dir }),
  z.object({ type: z.literal("post.delete"), id }),
  z.object({ type: z.literal("career.create"), name: z.string().max(64) }),
  z.object({ type: z.literal("career.update"), id, name: z.string().max(64) }),
  z.object({ type: z.literal("career.move"), id, dir }),
  z.object({ type: z.literal("career.delete"), id }),
  z.object({
    type: z.literal("career.rule"),
    id,
    minRankId: id.nullable(),
    operationHours: z.number().positive().max(1e5).nullable(),
    operationAreaId: id.nullable(),
    trainingHours: z.number().positive().max(1e5).nullable(),
    trainingAreaId: id.nullable(),
    serviceDays: z.number().int().positive().max(36500).nullable()
  }),
  z.object({ type: z.literal("step.create"), text: z.string().max(255) }),
  z.object({ type: z.literal("step.update"), id, text: z.string().max(255) }),
  z.object({ type: z.literal("step.move"), id, dir }),
  z.object({ type: z.literal("step.delete"), id }),
  z.object({ type: z.literal("takeover.rank"), rankId: id.nullable() })
]);
const org_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "org.edit");
  const action = await readValidatedBody(event, Action.parse);
  return runService(() => applyOrgAction(useDb(), actorOf(auth), action));
});

export { org_post as default };
//# sourceMappingURL=org.post.mjs.map
