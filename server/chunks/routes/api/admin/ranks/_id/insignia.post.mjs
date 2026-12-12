import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../_/service.mjs';
import { z } from 'zod';
import { s as setInsignia } from '../../../../../_/rank-admin.mjs';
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

const Body = z.object({ mime: z.string().max(32), data: z.string().max(145e4).regex(/^[A-Za-z0-9+/=]+$/) });
const insignia_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "ranks.edit");
  const body = await readValidatedBody(event, Body.parse);
  await runService(() => setInsignia(useDb(), actorOf(auth), idParam(event), body.mime, body.data));
  return { ok: true };
});

export { insignia_post as default };
//# sourceMappingURL=insignia.post.mjs.map
