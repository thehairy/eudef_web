import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { r as rightsData } from '../../../_/rights.mjs';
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

const rights_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  return rightsData(useDb());
});

export { rights_get as default };
//# sourceMappingURL=rights.get.mjs.map
