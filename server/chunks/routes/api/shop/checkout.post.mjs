import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, pv as featureEnabled, G as createError, pK as checkout } from '../../../nitro/nitro.mjs';
import { r as runService } from '../../../_/service.mjs';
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

const Body = z.object({
  productIds: z.array(z.number().int().positive()).min(1).max(100),
  /** Gutschein-Code (Schalter shop.coupons) */
  coupon: z.string().max(40).optional(),
  /** Summe, die die Person gesehen hat; weicht der Preis ab (Aktion ausverkauft, Event vorbei), wird nichts gekauft */
  total: z.number().int().min(0).optional()
});
const checkout_post = defineEventHandler(async (event) => {
  var _a;
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  if (((_a = body.coupon) == null ? void 0 : _a.trim()) && !await featureEnabled(db, "shop.coupons", { id: auth.memberId, isSuperuser: auth.card.isSuperuser })) {
    throw createError({ statusCode: 403, statusMessage: "Gutscheine sind noch nicht freigeschaltet." });
  }
  return runService(() => {
    var _a2;
    return checkout(db, auth.memberId, body.productIds, /* @__PURE__ */ new Date(), { coupon: ((_a2 = body.coupon) == null ? void 0 : _a2.trim()) || null, total: body.total });
  });
});

export { checkout_post as default };
//# sourceMappingURL=checkout.post.mjs.map
