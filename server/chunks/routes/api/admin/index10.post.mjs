import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, eM as setMilestoneLms, v as useSkilltreeEnv, eN as deleteMilestone, eO as moveMilestone, eP as updateMilestone, eQ as addMilestone } from '../../../nitro/nitro.mjs';
import { a as actorOf, r as runService } from '../../../_/service.mjs';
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

const Id = z.number().int().positive();
const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), areaId: Id, name: z.string().max(200), description: z.string().max(2e3).optional() }),
  z.object({ op: z.literal("update"), id: Id, name: z.string().max(200).optional(), description: z.string().max(2e3).optional() }),
  z.object({ op: z.literal("move"), id: Id, dir: z.union([z.literal(-1), z.literal(1)]) }),
  z.object({ op: z.literal("delete"), id: Id, confirm: z.boolean().optional() }),
  // Skilltree: abgeschlossen durch Abzeichen/Skill im LMS; lms null = Zuordnung lösen
  z.object({ op: z.literal("lms"), id: Id, lms: z.object({ projectId: z.string().min(1).max(128), kind: z.enum(["badge", "skill"]), ref: z.string().min(1).max(128), name: z.string().max(256) }).nullable() })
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
        return addMilestone(db, actor, body.areaId, body.name, body.description);
      case "update":
        return updateMilestone(db, actor, body.id, { name: body.name, description: body.description });
      case "move":
        return moveMilestone(db, actor, body.id, body.dir);
      case "delete":
        return deleteMilestone(db, actor, body.id, body.confirm);
      case "lms":
        return setMilestoneLms(db, useSkilltreeEnv(), actor, body.id, body.lms);
    }
  })) != null ? _a : { ok: true };
});

export { index_post as default };
//# sourceMappingURL=index10.post.mjs.map
