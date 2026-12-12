import { d as defineEventHandler, H as getRouterParam, B as getValidatedQuery, jv as loadIncomingCounts, i_ as useReadTarget, iY as DbConnectionParam, bj as getQuery } from '../../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService } from '../../../../../../_/service.mjs';
import { z } from 'zod';
import 'unhead/server';
import '../../../../../../_/vue.mjs';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const Query = z.object({ column: z.string().min(1).max(64), value: z.string().max(200) });
const refs_get = defineEventHandler(async (event) => {
  var _a;
  await requireSuperuser(event);
  const name = String((_a = getRouterParam(event, "name")) != null ? _a : "");
  const query = await getValidatedQuery(event, Query.parse);
  return runService(async () => loadIncomingCounts(await useReadTarget(DbConnectionParam.parse(getQuery(event).c)), name, query.column, query.value));
});

export { refs_get as default };
//# sourceMappingURL=refs.get.mjs.map
