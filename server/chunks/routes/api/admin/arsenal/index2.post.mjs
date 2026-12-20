import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, ad as useArmaEnv } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { g as grantPlayerItem } from '../../../../_/arsenal-tables.mjs';
import { r as requirePool } from '../../../../_/arsenal-admin.mjs';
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
import '../../../../_/weapon-classes.mjs';

const Body = z.object({
  memberId: z.number().int().positive().optional(),
  steamId: z.string().trim().max(32).optional(),
  klassenname: z.string().trim().min(1).max(255),
  bezeichnung: z.string().max(2e3).nullish(),
  scope: z.enum(["alle", "nur", "ausser"]),
  classes: z.array(z.string().max(32)).max(20).optional(),
  immerErlaubt: z.boolean().optional(),
  gueltigBis: z.string().max(40).nullish()
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "arsenal.edit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => grantPlayerItem(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), body));
});

export { index_post as default };
//# sourceMappingURL=index2.post.mjs.map
