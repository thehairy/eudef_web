import { d as defineEventHandler, c as createError } from '../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { v as viewerOf, i as idParam } from '../../../_/service.mjs';
import { f as eventView } from '../../../_/event.mjs';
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
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import '../../../_/aar.mjs';
import '../../../_/rank-times.mjs';
import '../../../_/records.mjs';
import '../../../_/unlock.mjs';

const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const data = await eventView(useDb(), idParam(event), viewerOf(auth));
  if (!data) throw createError({ statusCode: 404, statusMessage: "Event nicht gefunden" });
  return data;
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
