import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { d as deletionOverview } from '../../../_/privacy.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../../_/auth.mjs';
import 'drizzle-orm';
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../_/privacy2.mjs';

const index_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  return deletionOverview(useDb());
});

export { index_get as default };
//# sourceMappingURL=index3.get.mjs.map
