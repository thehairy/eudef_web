import { d as defineEventHandler, r as requireMember, X as setHeader, u as useDb } from '../../nitro/nitro.mjs';
import { a as portalOnline } from '../../_/presence.mjs';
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
  await requireMember(event);
  setHeader(event, "cache-control", "no-store");
  return { members: await portalOnline(useDb()) };
});

export { index_get as default };
//# sourceMappingURL=index15.get.mjs.map
