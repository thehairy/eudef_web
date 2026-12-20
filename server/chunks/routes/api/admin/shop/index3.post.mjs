import { aQ as isArsenalName, ha as GRANT_LIMITS, d as defineEventHandler, Y as requirePermission, u as useDb, aL as featureEnabled, G as createError, a as readValidatedBody, ad as useArmaEnv, hb as grantItems } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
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

const GrantBody = z.object({
  memberIds: z.array(z.number().int().positive()).min(1).max(GRANT_LIMITS.members),
  reason: z.string().max(GRANT_LIMITS.reason),
  item: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("product"), productId: z.number().int().positive(), periodDays: z.number().int().min(1).max(3650).nullable().optional() }),
    z.object({
      kind: z.literal("custom"),
      name: z.string().max(128),
      classNames: z.array(z.string().trim().max(255)).max(30),
      scope: z.enum(["alle", "nur", "ausser"]),
      scopeClasses: z.array(z.string().refine(isArsenalName, "Ung\xFCltige Waffenklasse.")).max(20),
      alwaysAllowed: z.boolean(),
      days: z.number().int().min(1).max(3650).nullable()
    })
  ])
});

const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "shop.purchases");
  const db = useDb();
  if (!await featureEnabled(db, "shop.grants", { id: auth.memberId, isSuperuser: auth.card.isSuperuser })) throw createError({ statusCode: 404, statusMessage: "Nicht gefunden" });
  const body = await readValidatedBody(event, GrantBody.parse);
  return runService(async () => {
    const pools = body.item.kind === "custom" && body.item.scope !== "alle" ? await weaponClassNames(db, useArmaEnv()) : void 0;
    return grantItems(db, actorOf(auth), body, { pools });
  });
});

export { index_post as default };
//# sourceMappingURL=index3.post.mjs.map
