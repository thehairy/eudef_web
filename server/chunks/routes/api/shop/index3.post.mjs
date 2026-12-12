import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, pv as featureEnabled, G as createError, pY as createRequest } from '../../../nitro/nitro.mjs';
import { r as runService } from '../../../_/service.mjs';
import { N as NewRequestBody } from '../../../_/shop-request-body.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, NewRequestBody.parse);
  const db = useDb();
  if (body.giftToId != null && !await featureEnabled(db, "shop.gifts", { id: auth.memberId, isSuperuser: auth.card.isSuperuser })) {
    throw createError({ statusCode: 403, statusMessage: "Geschenke sind noch nicht freigeschaltet." });
  }
  const viewer = { id: auth.memberId, isSuperuser: auth.card.isSuperuser };
  const market = await featureEnabled(db, "shop.market", viewer);
  return runService(() => createRequest(db, auth.memberId, body, /* @__PURE__ */ new Date(), { market }));
});

export { index_post as default };
//# sourceMappingURL=index3.post.mjs.map
