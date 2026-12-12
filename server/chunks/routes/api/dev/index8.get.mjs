import { d as defineEventHandler, X as setHeader, l3 as VIEW_AS_MINUTES, l4 as recentViews, u as useDb } from '../../../nitro/nitro.mjs';
import { c as requireViewAsOperator } from '../../../_/service.mjs';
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
  const { auth } = await requireViewAsOperator(event);
  setHeader(event, "cache-control", "no-store");
  const v = auth.viewAs;
  return {
    minutes: VIEW_AS_MINUTES,
    active: v ? { callsign: v.callsign, memberId: v.memberId, startedAt: v.startedAt.toISOString(), until: v.until.toISOString() } : null,
    recent: await recentViews(useDb())
  };
});

export { index_get as default };
//# sourceMappingURL=index8.get.mjs.map
