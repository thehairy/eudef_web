import { d as defineEventHandler, Y as requirePermission, B as getValidatedQuery, fA as purchaseLog, u as useDb } from '../../../../nitro/nitro.mjs';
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

const Query = z.object({
  member: z.coerce.number().int().positive().optional(),
  item: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).max(1e4).default(1)
});
const log_get = defineEventHandler(async (event) => {
  await requirePermission(event, "shop.purchases");
  const q = await getValidatedQuery(event, Query.parse);
  return purchaseLog(useDb(), { memberId: q.member, itemId: q.item, page: q.page });
});

export { log_get as default };
//# sourceMappingURL=log.get.mjs.map
