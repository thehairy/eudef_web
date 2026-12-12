import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, gn as deleteSkilltreeReport, go as saveSkilltreeReport, v as useSkilltreeEnv } from '../../../../nitro/nitro.mjs';
import { a as actorOf, r as runService } from '../../../../_/service.mjs';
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

const Id = z.number().int().positive();
const Condition = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("roleHours"), roleId: Id, hours: z.number().positive().max(99999), or: z.boolean().optional() }),
  z.object({ kind: z.literal("roleEvents"), roleId: Id, count: z.number().int().positive().max(9999), or: z.boolean().optional() }),
  z.object({ kind: z.literal("areaEvents"), areaId: Id, count: z.number().int().positive().max(9999), or: z.boolean().optional() }),
  z.object({ kind: z.literal("areaHours"), areaId: Id, type: z.enum(["operation", "training"]), hours: z.number().positive().max(99999), or: z.boolean().optional() }),
  z.object({ kind: z.literal("milestone"), milestoneId: Id, or: z.boolean().optional() })
]);
const Report = z.object({
  areaId: Id,
  lmsProjectId: z.string().min(1).max(128),
  lmsSkillId: z.string().min(1).max(128),
  lmsName: z.string().max(256).optional(),
  conditions: z.array(Condition).min(1).max(20)
});
const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), report: Report }),
  z.object({ op: z.literal("update"), id: Id, report: Report }),
  z.object({ op: z.literal("delete"), id: Id })
]);
const index_post = defineEventHandler(async (event) => {
  var _a;
  const auth = await requirePermission(event, "slots.templates");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const actor = actorOf(auth);
  return (_a = await runService(async () => {
    switch (body.op) {
      case "add":
        return saveSkilltreeReport(db, useSkilltreeEnv(), actor, null, body.report);
      case "update":
        return saveSkilltreeReport(db, useSkilltreeEnv(), actor, body.id, body.report);
      case "delete":
        return deleteSkilltreeReport(db, actor, body.id);
    }
  })) != null ? _a : { ok: true };
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
