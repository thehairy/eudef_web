import { d as defineEventHandler, aV as requireAnyPermission, H as getRouterParam, ag as isArsenalClassKey, G as createError, B as getValidatedQuery, u as useDb, ad as useArmaEnv } from '../../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../../_/service.mjs';
import { z } from 'zod';
import { a as listClassRows } from '../../../../../_/arsenal-tables.mjs';
import { r as requirePool } from '../../../../../_/arsenal-admin.mjs';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../../../../_/weapon-classes.mjs';

const Query = z.object({
  q: z.string().max(100).default(""),
  stufe: z.coerce.number().int().min(0).max(7).optional(),
  page: z.coerce.number().int().min(1).max(1e4).default(1)
});
const _key__get = defineEventHandler(async (event) => {
  var _a;
  await requireAnyPermission(event, ["arsenal.view", "arsenal.edit"]);
  const key = String((_a = getRouterParam(event, "key")) != null ? _a : "");
  if (key !== "alle" && !isArsenalClassKey(key)) throw createError({ statusCode: 404, statusMessage: "Unbekannte Waffenklasse" });
  const query = await getValidatedQuery(event, Query.parse);
  return runService(async () => {
    var _a2;
    return listClassRows(useDb(), await requirePool(useDb(), useArmaEnv()), key === "alle" ? null : key, { q: query.q, stage: (_a2 = query.stufe) != null ? _a2 : null, page: query.page });
  });
});

export { _key__get as default };
//# sourceMappingURL=_key_.get.mjs.map
