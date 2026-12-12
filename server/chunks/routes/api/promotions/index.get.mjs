import { d as defineEventHandler, aE as requireAnyPermission, u as useDb } from '../../../nitro/nitro.mjs';
import { a as promotionOverview } from '../../../_/promotion-overview.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const index_get = defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ["promo.review", "promo.direct", "promo.approve"]);
  const db = useDb();
  const data = await promotionOverview(db);
  const has = (k) => auth.permissions.includes(k);
  return {
    ...data,
    can: {
      decide: has("promo.review") || has("promo.direct"),
      direct: has("promo.direct")
    }
  };
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
