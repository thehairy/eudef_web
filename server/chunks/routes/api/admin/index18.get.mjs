import { d as defineEventHandler, Y as requirePermission, u as useDb, eb as sentList, ec as loadWelcome, ed as audienceOptions } from '../../../nitro/nitro.mjs';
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
  await requirePermission(event, "notify.send");
  const db = useDb();
  const [sent, welcome, options] = await Promise.all([sentList(db), loadWelcome(db), audienceOptions(db)]);
  return { sent, welcome, options };
});

export { index_get as default };
//# sourceMappingURL=index18.get.mjs.map
