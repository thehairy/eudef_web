import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, lk as setAbsence, ll as attendAbsence, lm as decideOpenAbsence } from '../../../../nitro/nitro.mjs';
import { v as viewerOf, r as runService, i as idParam } from '../../../../_/service.mjs';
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
const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("set"), memberId: Id, status: z.enum(["unexcused", "excused"]), reason: z.string().max(512).default("") }),
  z.object({ op: z.literal("decide"), memberId: Id, approve: z.boolean(), reason: z.string().max(512).default("") }),
  z.object({ op: z.literal("attended"), memberId: Id })
]);
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const v = viewerOf(auth);
  await runService(() => body.op === "set" ? setAbsence(db, v, idParam(event), body) : body.op === "attended" ? attendAbsence(db, v, idParam(event), body.memberId) : decideOpenAbsence(db, v, idParam(event), body));
  return { ok: true };
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
