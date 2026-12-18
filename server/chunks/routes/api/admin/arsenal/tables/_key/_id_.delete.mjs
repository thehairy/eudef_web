import { d as defineEventHandler, Y as requirePermission, H as getRouterParam, ag as isArsenalClassKey, G as createError, u as useDb, ad as useArmaEnv } from '../../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../../../_/service.mjs';
import { d as deleteClassRow } from '../../../../../../_/arsenal-tables.mjs';
import { r as requirePool } from '../../../../../../_/arsenal-admin.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../../../../../_/weapon-classes.mjs';

const _id__delete = defineEventHandler(async (event) => {
  var _a;
  const auth = await requirePermission(event, "arsenal.edit");
  const key = String((_a = getRouterParam(event, "key")) != null ? _a : "");
  const id = Number(getRouterParam(event, "id"));
  if (!isArsenalClassKey(key) || !Number.isInteger(id) || id < 1) throw createError({ statusCode: 404, statusMessage: "Unbekannte Zeile" });
  return runService(async () => deleteClassRow(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), key, id));
});

export { _id__delete as default };
//# sourceMappingURL=_id_.delete.mjs.map
