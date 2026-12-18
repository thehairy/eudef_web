import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, ad as useArmaEnv, hP as changeUnlockedItem, aQ as isArsenalName } from '../../../../../../nitro/nitro.mjs';
import { r as runService, i as idParam } from '../../../../../../_/service.mjs';
import { z } from 'zod';
import { r as requestActorOf } from '../../../../../../_/shop-request-body.mjs';
import { b as weaponClassNames } from '../../../../../../_/weapon-classes.mjs';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const Body = z.object({
  className: z.string().max(255),
  scope: z.enum(["alle", "nur", "ausser"]),
  scopeClasses: z.array(z.string().refine(isArsenalName, "Ung\xFCltige Waffenklasse.")).max(20),
  comment: z.string().max(2e3).optional()
});
const item_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "shop.custom");
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => {
    const pools = body.scope === "alle" ? void 0 : await weaponClassNames(useDb(), useArmaEnv());
    return changeUnlockedItem(useDb(), requestActorOf(auth), idParam(event), body, /* @__PURE__ */ new Date(), pools);
  });
});

export { item_post as default };
//# sourceMappingURL=item.post.mjs.map
