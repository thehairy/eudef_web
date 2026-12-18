import { d as defineEventHandler, aV as requireAnyPermission, u as useDb, ad as useArmaEnv } from '../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../_/service.mjs';
import { e as arsenalClassOverview } from '../../../../_/arsenal-tables.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../../../_/weapon-classes.mjs';

const index_get = defineEventHandler(async (event) => {
  await requireAnyPermission(event, ["arsenal.view", "arsenal.edit"]);
  return runService(async () => arsenalClassOverview(useDb(), await requirePool(useDb(), useArmaEnv())));
});

export { index_get as default };
//# sourceMappingURL=index4.get.mjs.map
