import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, ad as useArmaEnv, hF as saveProduct } from '../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../_/service.mjs';
import { P as ProductBody } from '../../../../../_/shop-body.mjs';
import { b as weaponClassNames } from '../../../../../_/weapon-classes.mjs';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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

const _id__patch = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "shop.catalog");
  const body = await readValidatedBody(event, ProductBody.parse);
  return runService(async () => {
    const pools = body.scope === "alle" ? void 0 : await weaponClassNames(useDb(), useArmaEnv());
    return saveProduct(useDb(), actorOf(auth), idParam(event), body, { pools });
  });
});

export { _id__patch as default };
//# sourceMappingURL=_id_.patch.mjs.map
