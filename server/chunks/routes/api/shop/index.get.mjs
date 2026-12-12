import { d as defineEventHandler, r as requireMember, B as getValidatedQuery, u as useDb, pv as featureEnabled, pI as cartView } from '../../../nitro/nitro.mjs';
import { z } from 'zod';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const Query = z.object({ coupon: z.string().max(40).optional() });
const index_get = defineEventHandler(async (event) => {
  var _a;
  const auth = await requireMember(event);
  const q = await getValidatedQuery(event, Query.parse);
  const db = useDb();
  const coupon = ((_a = q.coupon) == null ? void 0 : _a.trim()) && await featureEnabled(db, "shop.coupons", { id: auth.memberId, isSuperuser: auth.card.isSuperuser }) ? q.coupon.trim() : null;
  return cartView(db, auth.memberId, /* @__PURE__ */ new Date(), coupon);
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
