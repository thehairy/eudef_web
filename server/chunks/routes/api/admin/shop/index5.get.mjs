import { d as defineEventHandler, B as getValidatedQuery, Y as requirePermission, g9 as REQUEST_PERMISSION, ga as requestsAdmin, u as useDb } from '../../../../nitro/nitro.mjs';
import { z } from 'zod';
import { r as requestActorOf } from '../../../../_/shop-request-body.mjs';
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

const Query = z.object({ kind: z.enum(["custom", "service"]), filter: z.enum(["active", "closed", "mine"]).default("active") });
const index_get = defineEventHandler(async (event) => {
  const q = await getValidatedQuery(event, Query.parse);
  const auth = await requirePermission(event, REQUEST_PERMISSION[q.kind]);
  return requestsAdmin(useDb(), q.kind, requestActorOf(auth), q.filter);
});

export { index_get as default };
//# sourceMappingURL=index5.get.mjs.map
