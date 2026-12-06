import { d as defineEventHandler, r as readValidatedBody } from '../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { a as actorOf, r as runService } from '../../../_/service.mjs';
import { z } from 'zod';
import { s as saveRules, d as deleteRole, a as setRoleDisabled, b as renameRole, u as updateRole, c as addRole } from '../../../_/role-admin.mjs';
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
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import '../../../_/unlock.mjs';

const Id = z.number().int().positive();
const Level = z.enum(["X", "1", "2"]);
const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), name: z.string().max(64), areaId: Id.nullable().optional() }),
  z.object({ op: z.literal("update"), id: Id, areaId: Id.optional(), hint: z.string().max(255).optional(), baseUnlock: z.boolean().optional() }),
  z.object({ op: z.literal("rename"), id: Id, name: z.string().max(200) }),
  z.object({ op: z.literal("disable"), id: Id, disabled: z.boolean() }),
  z.object({ op: z.literal("delete"), id: Id }),
  z.object({
    op: z.literal("rules"),
    rules: z.array(z.object({
      ifRoleId: Id,
      ifLevels: z.array(Level).max(3),
      thenRoleIds: z.array(Id).max(100),
      thenLevel: Level
    })).max(500),
    version: z.string().max(32).optional()
  })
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
        return addRole(db, actor, body.name, body.areaId);
      case "update":
        return updateRole(db, actor, body.id, { areaId: body.areaId, hint: body.hint, baseUnlock: body.baseUnlock });
      case "rename":
        return renameRole(db, actor, body.id, body.name);
      case "disable":
        return setRoleDisabled(db, actor, body.id, body.disabled);
      case "delete":
        return deleteRole(db, actor, body.id);
      case "rules":
        return saveRules(db, actor, body.rules, body.version);
    }
  })) != null ? _a : { ok: true };
});

export { index_post as default };
//# sourceMappingURL=index5.post.mjs.map
