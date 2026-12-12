import { d as defineEventHandler, r as requireMember, X as setHeader, u as useDb } from '../../nitro/nitro.mjs';
import { s as statusPage } from '../../_/views.mjs';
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
  const auth = await requireMember(event);
  setHeader(event, "cache-control", "no-store");
  const manager = auth.permissions.includes("status.manage");
  return { ...await statusPage(useDb(), manager ? "manager" : "member", { memberId: auth.memberId }), manager };
});

export { index_get as default };
//# sourceMappingURL=index19.get.mjs.map
