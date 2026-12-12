import { d as defineEventHandler, l_ as parseLiveScopes, bj as getQuery, X as setHeader, l$ as readLive, u as useDb } from '../../nitro/nitro.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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
  const scopes = parseLiveScopes(getQuery(event).s);
  setHeader(event, "cache-control", "no-store");
  return { revs: await readLive(useDb(), scopes) };
});

export { index_get as default };
//# sourceMappingURL=index9.get.mjs.map
