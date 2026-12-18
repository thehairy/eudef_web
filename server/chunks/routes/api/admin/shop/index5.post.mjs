import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, ad as useArmaEnv, hF as saveProduct } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { P as ProductBody } from '../../../../_/shop-body.mjs';
import { d as deleteProductDraft } from '../../../../_/shop-product-drafts.mjs';
import { b as weaponClassNames } from '../../../../_/weapon-classes.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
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

const Body = ProductBody.extend({ draftId: z.number().int().positive().optional() });
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "shop.catalog");
  const { draftId, ...body } = await readValidatedBody(event, Body.parse);
  return runService(async () => {
    const pools = body.scope === "alle" ? void 0 : await weaponClassNames(useDb(), useArmaEnv());
    const res = await saveProduct(useDb(), actorOf(auth), null, body, { pools });
    if (draftId) await deleteProductDraft(useDb(), auth.memberId, draftId);
    return res;
  });
});

export { index_post as default };
//# sourceMappingURL=index5.post.mjs.map
