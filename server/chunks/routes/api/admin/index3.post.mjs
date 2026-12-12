import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, aF as bingoAdmin, aG as saveBingoSettings, aH as BINGO_AUTO, aI as BINGO_OBJECTIONS_MIN, aJ as BINGO_OBJECTIONS_MAX } from '../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../_/service.mjs';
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

const Body = z.object({
  enabled: z.boolean(),
  objections: z.number().int().min(BINGO_OBJECTIONS_MIN).max(BINGO_OBJECTIONS_MAX),
  auto: z.object(Object.fromEntries(BINGO_AUTO.map((k) => [k, z.boolean()])))
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "bingo.manage");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  await runService(() => saveBingoSettings(db, actorOf(auth), body));
  return bingoAdmin(db);
});

export { index_post as default };
//# sourceMappingURL=index3.post.mjs.map
