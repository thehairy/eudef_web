import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb } from '../../../../../../../nitro/nitro.mjs';
import { r as runService, i as idParam } from '../../../../../../../_/service.mjs';
import { a as MarketDisputeBody } from '../../../../../../../_/shop-market-body.mjs';
import { r as requestActorOf } from '../../../../../../../_/shop-request-body.mjs';
import { s as settleDispute } from '../../../../../../../_/shop-market.mjs';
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

const dispute_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, MarketDisputeBody.parse);
  return runService(() => settleDispute(useDb(), requestActorOf(auth), idParam(event), body));
});

export { dispute_post as default };
//# sourceMappingURL=dispute.post.mjs.map
