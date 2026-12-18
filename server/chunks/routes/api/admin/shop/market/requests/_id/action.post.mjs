import { d as defineEventHandler, aV as requireAnyPermission, a as readValidatedBody, u as useDb, ad as useArmaEnv, hD as actOnRequest } from '../../../../../../../nitro/nitro.mjs';
import { r as runService, i as idParam } from '../../../../../../../_/service.mjs';
import { R as RequestActionBody, r as requestActorOf } from '../../../../../../../_/shop-request-body.mjs';
import { b as weaponClassNames } from '../../../../../../../_/weapon-classes.mjs';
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

const action_post = defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ["shop.services", "shop.purchases"]);
  const body = await readValidatedBody(event, RequestActionBody.parse);
  return runService(async () => {
    var _a;
    const pools = ((_a = body.scopeClasses) == null ? void 0 : _a.length) ? await weaponClassNames(useDb(), useArmaEnv()) : void 0;
    return actOnRequest(useDb(), requestActorOf(auth), idParam(event), "provider", body, /* @__PURE__ */ new Date(), pools);
  });
});

export { action_post as default };
//# sourceMappingURL=action.post.mjs.map
