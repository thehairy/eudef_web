import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
import { z } from 'zod';
import { a9 as addSpecialTime, aa as setPromotionDate } from '../../../../_/aar.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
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
import '../../../../_/member-admin.mjs';
import '../../../../_/people.mjs';
import '../../../../_/rank-times.mjs';
import '../../../../_/records.mjs';
import '../../../../_/unlock.mjs';

const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("special"), kind: z.enum(["operation", "training"]), areaId: z.number().int().positive(), hours: z.number(), reason: z.string().max(512) }),
  z.object({ op: z.literal("promotionDate"), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })
]);
const hours_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.hours");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  return runService(async () => body.op === "special" ? addSpecialTime(db, actorOf(auth), idParam(event), body) : (await setPromotionDate(db, actorOf(auth), idParam(event), body.day), { ok: true }));
});

export { hours_post as default };
//# sourceMappingURL=hours.post.mjs.map
