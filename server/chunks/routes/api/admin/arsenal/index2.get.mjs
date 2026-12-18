import { d as defineEventHandler, aV as requireAnyPermission, B as getValidatedQuery, u as useDb, ad as useArmaEnv } from '../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../_/service.mjs';
import { z } from 'zod';
import { l as listPlayerItems } from '../../../../_/arsenal-tables.mjs';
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

const Query = z.object({ q: z.string().max(100).default(""), abgelaufen: z.enum(["0", "1"]).default("0") });
const index_get = defineEventHandler(async (event) => {
  await requireAnyPermission(event, ["arsenal.view", "arsenal.edit"]);
  const query = await getValidatedQuery(event, Query.parse);
  return runService(async () => listPlayerItems(useDb(), await requirePool(useDb(), useArmaEnv()), { q: query.q, expired: query.abgelaufen === "1" }));
});

export { index_get as default };
//# sourceMappingURL=index2.get.mjs.map
