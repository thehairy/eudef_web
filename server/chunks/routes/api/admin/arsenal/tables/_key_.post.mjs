import { d as defineEventHandler, Y as requirePermission, H as getRouterParam, ag as isArsenalClassKey, G as createError, a as readValidatedBody, u as useDb, ad as useArmaEnv } from '../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../../_/service.mjs';
import { z } from 'zod';
import { b as addClassRows } from '../../../../../_/arsenal-tables.mjs';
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

const Extra = z.record(z.string().max(64), z.union([z.string().max(2e3), z.number(), z.null()]));
const Row = z.object({
  klassenname: z.string().trim().min(1).max(255),
  bezeichnung: z.string().max(2e3).nullish(),
  stufe: z.number().int().min(0).max(7),
  extra: Extra.optional()
});
const Body = z.object({ rows: z.array(Row).min(1).max(1e3) });
const _key__post = defineEventHandler(async (event) => {
  var _a;
  const auth = await requirePermission(event, "arsenal.edit");
  const key = String((_a = getRouterParam(event, "key")) != null ? _a : "");
  if (!isArsenalClassKey(key)) throw createError({ statusCode: 404, statusMessage: "Unbekannte Waffenklasse" });
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => addClassRows(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), key, body.rows));
});

export { _key__post as default };
//# sourceMappingURL=_key_.post.mjs.map
