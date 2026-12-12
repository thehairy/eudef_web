import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, nv as reportEvent, nw as withdrawReport, nx as objectReport } from '../../../../nitro/nitro.mjs';
import { i as idParam, a as actorOf, r as runService } from '../../../../_/service.mjs';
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

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("report"), ref: z.string().max(24) }),
  z.object({ action: z.literal("withdraw"), reportId: z.number().int().positive() }),
  z.object({ action: z.literal("object"), reportId: z.number().int().positive(), on: z.boolean() })
]);
const bingo_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const id = idParam(event);
  const actor = actorOf(auth);
  return runService(() => {
    if (body.action === "report") return reportEvent(db, id, actor, body.ref);
    if (body.action === "withdraw") return withdrawReport(db, id, actor, body.reportId);
    return objectReport(db, id, actor, body.reportId, body.on);
  });
});

export { bingo_post as default };
//# sourceMappingURL=bingo.post.mjs.map
