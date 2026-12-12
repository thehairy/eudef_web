import { d as defineEventHandler, jt as loadSavedQueries, iY as DbConnectionParam, bj as getQuery, u as useDb } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, a as actorOf } from '../../../../_/service.mjs';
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

const index_get = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  return loadSavedQueries(useDb(), actorOf(auth), DbConnectionParam.parse(getQuery(event).c));
});

export { index_get as default };
//# sourceMappingURL=index2.get.mjs.map
