import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, fv as refundItem, u as useDb } from '../../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../../_/service.mjs';
import { A as AmountReason } from '../../../../../../_/shop-body.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const refund_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "shop.purchases");
  const body = await readValidatedBody(event, AmountReason.parse);
  return runService(() => refundItem(useDb(), actorOf(auth), idParam(event), body));
});

export { refund_post as default };
//# sourceMappingURL=refund.post.mjs.map
