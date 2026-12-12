import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, ps as decidePromotion } from '../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../_/service.mjs';
import { z } from 'zod';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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

const Body = z.object({ approve: z.boolean(), reason: z.string().max(512).default("") });
const decide_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "promo.approve");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  await runService(() => db.transaction((tx) => decidePromotion(tx, actorOf(auth), idParam(event), body.approve, body.reason)));
  return { ok: true };
});

export { decide_post as default };
//# sourceMappingURL=decide.post.mjs.map
