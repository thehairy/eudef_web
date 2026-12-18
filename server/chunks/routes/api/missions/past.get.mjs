import { d as defineEventHandler, r as requireMember, c3 as getQuery, u as useDb } from '../../../nitro/nitro.mjs';
import { p as pastOperations, P as PAST_PAGE } from '../../../_/mission-view.mjs';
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
import '../../../_/radio.mjs';
import '../../../_/briefing-visibility.mjs';
import '../../../_/landing.mjs';
import '../../../_/public-mission.mjs';

const past_get = defineEventHandler(async (event) => {
  var _a;
  await requireMember(event);
  const q = getQuery(event);
  const offset = Number((_a = q.offset) != null ? _a : 0);
  return pastOperations(useDb(), {
    offset: Number.isFinite(offset) ? offset : 0,
    limit: PAST_PAGE,
    q: typeof q.q === "string" ? q.q : ""
  });
});

export { past_get as default };
//# sourceMappingURL=past.get.mjs.map
