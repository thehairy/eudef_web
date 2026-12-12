import { d as defineEventHandler, aE as requireAnyPermission, a as readValidatedBody, u as useDb } from '../../../../nitro/nitro.mjs';
import { i as idParam, a as actorOf, r as runService } from '../../../../_/service.mjs';
import { z } from 'zod';
import { w as withdrawFromOverview, c as clearRejection, r as rejectFromOverview, p as planFromOverview } from '../../../../_/promotion-overview.mjs';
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

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("plan"), reason: z.string().max(400).default("") }),
  z.object({ action: z.literal("reject"), reason: z.string().max(512) }),
  z.object({ action: z.literal("clear") }),
  z.object({ action: z.literal("withdraw"), planId: z.number().int().positive() })
]);
const _id__post = defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ["promo.review", "promo.direct"]);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const id = idParam(event);
  const actor = actorOf(auth);
  return runService(() => db.transaction(async (tx) => {
    switch (body.action) {
      case "plan":
        return planFromOverview(tx, actor, id, { reason: body.reason });
      case "reject":
        return rejectFromOverview(tx, actor, id, body.reason);
      case "clear":
        return clearRejection(tx, actor, id);
      case "withdraw":
        return withdrawFromOverview(tx, actor, id, body.planId, { direct: auth.permissions.includes("promo.direct") });
    }
  }));
});

export { _id__post as default };
//# sourceMappingURL=_id_.post.mjs.map
