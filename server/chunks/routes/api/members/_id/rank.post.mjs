import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, mN as planPromotion, mO as promote } from '../../../../nitro/nitro.mjs';
import { i as idParam, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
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

const Body = z.object({
  when: z.enum(["now", "plan"]),
  toRankId: z.number().int().positive(),
  kind: z.enum(["regular", "extraordinary", "demotion"]),
  reason: z.string().max(512).default(""),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
});
const rank_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "promo.direct");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const id = idParam(event);
  return runService(async () => {
    var _a;
    if (body.when === "plan") {
      const r2 = await planPromotion(db, actorOf(auth), id, body);
      return { text: `Vorgemerkt: ${r2.to}. Der Zeus kann sie bei einer Mission aussprechen \u2013 oder du sprichst sie im Dashboard aus.` };
    }
    const r = await db.transaction((tx) => promote(tx, actorOf(auth), id, { toRankId: body.toRankId, kind: body.kind, reason: body.reason, date: body.date, announceReason: { text: body.reason, by: auth.card.callsign } }, { announce: true }));
    return { text: `Rang ge\xE4ndert: ${(_a = r == null ? void 0 : r.to) != null ? _a : ""}. In der Dienstakte eingetragen.` };
  });
});

export { rank_post as default };
//# sourceMappingURL=rank.post.mjs.map
