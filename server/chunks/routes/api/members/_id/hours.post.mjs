import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, m8 as addSpecialTime, m9 as setPromotionDate } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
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
