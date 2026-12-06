import { d as defineEventHandler, j as getQuery } from '../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { p as pastOperations, P as PAST_PAGE } from '../../../_/mission-view.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import '@iconify/utils';
import 'consola';
import 'drizzle-orm';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../_/aar.mjs';
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import '../../../_/rank-times.mjs';
import '../../../_/records.mjs';
import '../../../_/unlock.mjs';
import '../../../_/briefing-attachments.mjs';
import '../../../_/briefing.mjs';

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
