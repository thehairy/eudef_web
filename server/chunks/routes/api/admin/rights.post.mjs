import { d as defineEventHandler, r as readValidatedBody } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser, a as actorOf, r as runService } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { z } from 'zod';
import { s as setPermissionText, a as setSuperuser, b as setGrant, P as PERMISSION_DESCRIPTION_MAX, c as PERMISSION_NAME_MAX } from '../../../_/rights.mjs';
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
import '../../../_/auth.mjs';
import 'drizzle-orm';
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';

const Target = z.union([
  z.object({ career: z.number().int().positive() }).strict(),
  z.object({ post: z.number().int().positive() }).strict(),
  z.object({ member: z.number().int().positive() }).strict()
]);
const Body = z.discriminatedUnion("type", [
  z.object({ type: z.literal("grant"), permission: z.string().max(64), target: Target, on: z.boolean() }),
  z.object({ type: z.literal("superuser"), memberId: z.number().int().positive(), on: z.boolean() }),
  z.object({ type: z.literal("text"), permission: z.string().max(64), name: z.string().max(PERMISSION_NAME_MAX + 64), description: z.string().max(PERMISSION_DESCRIPTION_MAX + 64) })
]);
const rights_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const actor = actorOf(auth);
  await runService(async () => {
    switch (body.type) {
      case "grant":
        return setGrant(db, actor, body);
      case "superuser":
        return setSuperuser(db, actor, body.memberId, body.on);
      case "text":
        return setPermissionText(db, actor, body);
    }
  });
  return { ok: true };
});

export { rights_post as default };
//# sourceMappingURL=rights.post.mjs.map
