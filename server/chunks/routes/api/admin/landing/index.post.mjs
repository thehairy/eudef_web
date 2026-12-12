import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { u as uploadLandingImage } from '../../../../_/landing.mjs';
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

const Body = z.object({ data: z.string().min(1).max(43e5).regex(/^[A-Za-z0-9+/=]+$/) });
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "landing.edit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => uploadLandingImage(useDb(), actorOf(auth), body.data));
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
