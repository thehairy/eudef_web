import { d as defineEventHandler, r as requireMember, u as useDb } from '../../../nitro/nitro.mjs';
import { a as orgUnitTiles } from '../../../_/org-chart.mjs';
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

const units_get = defineEventHandler(async (event) => {
  await requireMember(event);
  return orgUnitTiles(useDb());
});

export { units_get as default };
//# sourceMappingURL=units.get.mjs.map
