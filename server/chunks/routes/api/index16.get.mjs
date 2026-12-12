import { d as defineEventHandler, r as requireMember, u as useDb, mx as promotionPlans, my as promotionRequests } from '../../nitro/nitro.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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
  const auth = await requireMember(event);
  const db = useDb();
  const approve = auth.permissions.includes("promo.approve");
  const direct = auth.permissions.includes("promo.direct");
  return {
    requests: approve || direct ? await promotionRequests(db, { pendingOnly: true }) : [],
    plans: direct ? await promotionPlans(db) : []
  };
});

export { index_get as default };
//# sourceMappingURL=index16.get.mjs.map
