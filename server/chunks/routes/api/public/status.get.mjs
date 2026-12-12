import { d as defineEventHandler, u as useDb, dr as loadStatusSettings, G as createError, X as setHeader } from '../../../nitro/nitro.mjs';
import { s as statusPage } from '../../../_/views.mjs';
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

const status_get = defineEventHandler(async (event) => {
  const db = useDb();
  const st = await loadStatusSettings(db);
  if (!st.public) throw createError({ statusCode: 404, statusMessage: "Die Statusseite ist nicht \xF6ffentlich." });
  setHeader(event, "cache-control", "public, max-age=30");
  return statusPage(db, "public");
});

export { status_get as default };
//# sourceMappingURL=status.get.mjs.map
