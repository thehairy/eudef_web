import { d as defineEventHandler, r as readValidatedBody } from '../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { a as actorOf, r as runService } from '../../../_/service.mjs';
import { z } from 'zod';
import { d as deleteChangelog, u as updateChangelog, a as addChangelog, C as ChangelogInput } from '../../../_/changelog.mjs';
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

const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), entry: ChangelogInput }),
  z.object({ op: z.literal("update"), id: z.number().int().positive(), entry: ChangelogInput }),
  z.object({ op: z.literal("delete"), id: z.number().int().positive() })
]);
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "changelog.edit");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const actor = actorOf(auth);
  return runService(async () => {
    switch (body.op) {
      case "add":
        return addChangelog(db, actor, body.entry);
      case "update":
        return updateChangelog(db, actor, body.id, body.entry);
      case "delete":
        return deleteChangelog(db, actor, body.id);
    }
  });
});

export { index_post as default };
//# sourceMappingURL=index3.post.mjs.map
