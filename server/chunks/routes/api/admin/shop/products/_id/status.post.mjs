import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, g1 as setProductStatus, u as useDb } from '../../../../../../nitro/nitro.mjs';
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

const Body = z.object({ active: z.boolean(), keep: z.boolean().optional() });
const status_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "shop.catalog");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => setProductStatus(useDb(), actorOf(auth), idParam(event), body));
});

export { status_post as default };
//# sourceMappingURL=status.post.mjs.map
