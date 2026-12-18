import { d as defineEventHandler, Y as requirePermission, B as getValidatedQuery, u as useDb, aB as loadArsenalSettings, aC as armaPool, ad as useArmaEnv } from '../../../../nitro/nitro.mjs';
import { z } from 'zod';
import { a as listClassRows } from '../../../../_/arsenal-tables.mjs';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../../../_/weapon-classes.mjs';

const Query = z.object({ q: z.string().trim().min(2).max(64) });
const classes_get = defineEventHandler(async (event) => {
  await requirePermission(event, "shop.catalog");
  const { q } = await getValidatedQuery(event, Query.parse);
  const db = useDb();
  const settings = await loadArsenalSettings(db);
  const pool = await armaPool(db, useArmaEnv(), settings);
  if (!pool) return { connected: false, rows: [] };
  try {
    const res = await listClassRows(db, { settings, pool }, null, { q });
    return { connected: true, rows: res.rows.slice(0, 50).map((r) => ({ klassenname: r.klassenname, bezeichnung: r.bezeichnung, key: r.key, stufe: r.stufe })) };
  } catch {
    return { connected: false, rows: [] };
  }
});

export { classes_get as default };
//# sourceMappingURL=classes.get.mjs.map
