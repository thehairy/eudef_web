import { d as defineEventHandler, r as requireMember, X as setHeader, u as useDb, E as useTsEnv } from '../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../_/service.mjs';
import { o as onlineForLinking } from '../../../../_/link.mjs';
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

const online_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  setHeader(event, "cache-control", "no-store");
  return runService(() => onlineForLinking(useDb(), useTsEnv(), auth.memberId));
});

export { online_get as default };
//# sourceMappingURL=online.get.mjs.map
