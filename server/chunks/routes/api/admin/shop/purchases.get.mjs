import { d as defineEventHandler, Y as requirePermission, B as getValidatedQuery, g3 as purchasesAdmin, u as useDb, g4 as ITEM_STATUS_KEYS } from '../../../../nitro/nitro.mjs';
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
  status: z.union([z.literal("open"), z.enum(ITEM_STATUS_KEYS)]).optional(),
  member: z.coerce.number().int().positive().optional(),
  product: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).max(1e4).default(1)
});
const purchases_get = defineEventHandler(async (event) => {
  await requirePermission(event, "shop.purchases");
  const q = await getValidatedQuery(event, Query.parse);
  return purchasesAdmin(useDb(), { status: q.status, memberId: q.member, productId: q.product, page: q.page });
});

export { purchases_get as default };
//# sourceMappingURL=purchases.get.mjs.map
