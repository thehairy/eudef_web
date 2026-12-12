import { d as defineEventHandler, H as getRouterParam, B as getValidatedQuery, jw as DbRowsQuery, u as useDb, iY as DbConnectionParam, bj as getQuery, jx as loadRows, i_ as useReadTarget, jy as parseDbFilters, i$ as logQuery } from '../../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../../../_/service.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const rows_get = defineEventHandler(async (event) => {
  var _a;
  const auth = await requireSuperuser(event);
  const name = String((_a = getRouterParam(event, "name")) != null ? _a : "");
  const query = await getValidatedQuery(event, DbRowsQuery.parse);
  const db = useDb();
  const connection = DbConnectionParam.parse(getQuery(event).c);
  return runService(async () => {
    const res = await loadRows(await useReadTarget(connection), name, query, parseDbFilters(query.f));
    await logQuery(db, actorOf(auth), { kind: "browse", statement: res.statement, tableName: name, rows: res.rows.length, durationMs: res.ms, connection });
    return res;
  });
});

export { rows_get as default };
//# sourceMappingURL=rows.get.mjs.map
