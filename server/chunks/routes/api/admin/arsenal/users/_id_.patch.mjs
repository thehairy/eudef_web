import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, ad as useArmaEnv } from '../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../_/service.mjs';
import { z } from 'zod';
import { r as requirePool } from '../../../../../_/arsenal-admin.mjs';
import { h as setUserRank } from '../../../../../_/arsenal-tables.mjs';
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
  rangZahl: z.number().int().min(0).max(20).optional(),
  custom: z.boolean().optional()
}).refine((b) => b.rangZahl !== void 0 || b.custom !== void 0, "rangZahl oder custom fehlt");
const _id__patch = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "arsenal.edit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => setUserRank(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), idParam(event), body));
});

export { _id__patch as default };
//# sourceMappingURL=_id_.patch.mjs.map
