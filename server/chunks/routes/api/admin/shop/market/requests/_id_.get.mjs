import { d as defineEventHandler, aE as requireAnyPermission, u as useDb } from '../../../../../../nitro/nitro.mjs';
import { r as runService, i as idParam } from '../../../../../../_/service.mjs';
import { r as requestActorOf } from '../../../../../../_/shop-request-body.mjs';
import { a as marketRequestView } from '../../../../../../_/shop-market.mjs';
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

const _id__get = defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ["shop.services", "shop.purchases"]);
  return runService(() => marketRequestView(useDb(), requestActorOf(auth), idParam(event)));
});

export { _id__get as default };
//# sourceMappingURL=_id_.get.mjs.map
