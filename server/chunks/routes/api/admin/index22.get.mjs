import { d as defineEventHandler, Y as requirePermission, u as useDb } from '../../../nitro/nitro.mjs';
import { s as sanctionAdminData } from '../../../_/sanction-admin.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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

const index_get = defineEventHandler(async (event) => {
  await requirePermission(event, "sanctions.rules");
  return sanctionAdminData(useDb());
});

export { index_get as default };
//# sourceMappingURL=index22.get.mjs.map
