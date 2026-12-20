import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../../../../../nitro/nitro.mjs';
import { r as runService, i as idParam } from '../../../../../../../_/service.mjs';
import { M as MarketReviewBody } from '../../../../../../../_/shop-market-body.mjs';
import { r as requestActorOf } from '../../../../../../../_/shop-request-body.mjs';
import { r as reviewOffer } from '../../../../../../../_/shop-market.mjs';
import 'unhead/server';
import '../../../../../../../_/vue.mjs';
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

const review_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "shop.services");
  const body = await readValidatedBody(event, MarketReviewBody.parse);
  return runService(() => reviewOffer(useDb(), requestActorOf(auth), idParam(event), body));
});

export { review_post as default };
//# sourceMappingURL=review.post.mjs.map
