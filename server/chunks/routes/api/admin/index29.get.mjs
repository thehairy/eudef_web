import { d as defineEventHandler, u as useDb } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../_/service.mjs';
import { l as loadYearReviewSettings, y as yearReviewReach, a as yearReviewDefaults } from '../../../_/year-review.mjs';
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
  await requireSuperuser(event);
  const db = useDb();
  const settings = await loadYearReviewSettings(db);
  return { settings, defaults: yearReviewDefaults(), reach: await yearReviewReach(db, settings.year, settings.minOperations) };
});

export { index_get as default };
//# sourceMappingURL=index29.get.mjs.map
