import { d as defineEventHandler, Y as requirePermission, H as getRouterParam, ag as isArsenalClassKey, G as createError, a as readValidatedBody, u as useDb, ad as useArmaEnv, af as ARSENAL_CLASS_KEYS } from '../../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../../../_/service.mjs';
import { z } from 'zod';
import { c as updateClassRow } from '../../../../../../_/arsenal-tables.mjs';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../../../../../_/weapon-classes.mjs';

const Body = z.object({
  klassenname: z.string().trim().min(1).max(255).optional(),
  bezeichnung: z.string().max(2e3).nullish(),
  stufe: z.number().int().min(0).max(7).optional(),
  extra: z.record(z.string().max(64), z.union([z.string().max(2e3), z.number(), z.null()])).optional(),
  moveTo: z.enum(ARSENAL_CLASS_KEYS).optional()
});
const _id__patch = defineEventHandler(async (event) => {
  var _a;
  const auth = await requirePermission(event, "arsenal.edit");
  const key = String((_a = getRouterParam(event, "key")) != null ? _a : "");
  const id = Number(getRouterParam(event, "id"));
  if (!isArsenalClassKey(key) || !Number.isInteger(id) || id < 1) throw createError({ statusCode: 404, statusMessage: "Unbekannte Zeile" });
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => updateClassRow(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), key, id, body));
});

export { _id__patch as default };
//# sourceMappingURL=_id_.patch.mjs.map
