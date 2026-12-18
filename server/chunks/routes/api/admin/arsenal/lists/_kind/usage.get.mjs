import { d as defineEventHandler, aV as requireAnyPermission, B as getValidatedQuery, H as getRouterParam, G as createError, u as useDb, ad as useArmaEnv } from '../../../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../../../_/service.mjs';
import { z } from 'zod';
import { l as listKindOf, a as listCtx } from '../../../../../../_/arsenal-lists.mjs';
import { a as weaponClassUsage } from '../../../../../../_/weapon-classes.mjs';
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
import '../../../../../../_/arsenal-admin.mjs';
import '../../../../../../_/arsenal-migrate.mjs';

const Query = z.object({ klasse: z.string().trim().min(1).max(64) });
const usage_get = defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ["arsenal.view", "arsenal.edit"]);
  const query = await getValidatedQuery(event, Query.parse);
  return runService(async () => {
    if (listKindOf(getRouterParam(event, "kind")) !== "weapons") throw createError({ statusCode: 404, statusMessage: "Nur f\xFCr Waffenklassen" });
    const ctx = await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser });
    return weaponClassUsage(useDb(), ctx.pool, ctx.settings, query.klasse);
  });
});

export { usage_get as default };
//# sourceMappingURL=usage.get.mjs.map
