import { d as defineEventHandler, B as getValidatedQuery, u as useDb, dg as PERIOD_KEY_RE } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../_/service.mjs';
import { z } from 'zod';
import { a as donationsAdmin } from '../../../_/donations.mjs';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const Query = z.object({ period: z.string().regex(PERIOD_KEY_RE).optional() });
const index_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  const q = await getValidatedQuery(event, Query.parse);
  return donationsAdmin(useDb(), q);
});

export { index_get as default };
//# sourceMappingURL=index12.get.mjs.map
