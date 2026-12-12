import { d as defineEventHandler, B as getValidatedQuery, iX as DbBundleQuery, u as useDb, iY as DbConnectionParam, bj as getQuery, iZ as loadBundle, i_ as useReadTarget, i$ as logQuery } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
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

const bundle_get = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const query = await getValidatedQuery(event, DbBundleQuery.parse);
  const db = useDb();
  const connection = DbConnectionParam.parse(getQuery(event).c);
  return runService(async () => {
    const res = await loadBundle(await useReadTarget(connection), query.table, query.id);
    const rows = res.groups.reduce((n, g) => n + g.rows.length, 1);
    await logQuery(db, actorOf(auth), {
      kind: "bundle",
      statement: `Datensatz ${res.root.table} ${res.root.key} = ${res.root.id}`,
      tableName: res.root.table,
      rows,
      durationMs: res.ms,
      connection,
      note: `${res.groups.length} Tabellen, ${res.statements} Abfragen${res.skipped.length ? `, ${res.skipped.length} \xFCber der Grenze` : ""}`
    });
    return res;
  });
});

export { bundle_get as default };
//# sourceMappingURL=bundle.get.mjs.map
