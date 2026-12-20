import { d as defineEventHandler, Y as requirePermission, H as getRouterParam, G as createError, a as readValidatedBody, u as useDb, ad as useArmaEnv } from '../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../../_/service.mjs';
import { z } from 'zod';
import { u as updatePlayerItem } from '../../../../../_/arsenal-tables.mjs';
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

const Body = z.object({
  bezeichnung: z.string().max(2e3).nullish(),
  scope: z.enum(["alle", "nur", "ausser"]).optional(),
  classes: z.array(z.string().max(32)).max(20).optional(),
  immerErlaubt: z.boolean().optional(),
  gueltigBis: z.string().max(40).nullish()
});
const _id__patch = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "arsenal.edit");
  const id = Number(getRouterParam(event, "id"));
  if (!Number.isInteger(id) || id < 1) throw createError({ statusCode: 404, statusMessage: "Unbekannter Eintrag" });
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => updatePlayerItem(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), id, body));
});

export { _id__patch as default };
//# sourceMappingURL=_id_.patch.mjs.map
