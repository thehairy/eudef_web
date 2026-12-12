import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, fx as rejectItem, u as useDb } from '../../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../../_/service.mjs';
import { z } from 'zod';
import 'unhead/server';
import '../../../../../../_/vue.mjs';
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

const Body = z.object({ reason: z.string().trim().min(3, "Bitte eine Begr\xFCndung angeben.").max(512) });
const reject_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "shop.purchases");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => rejectItem(useDb(), actorOf(auth), idParam(event), body.reason));
});

export { reject_post as default };
//# sourceMappingURL=reject.post.mjs.map
