import { d as defineEventHandler, c as createError, m as setResponseHeaders } from '../../../../nitro/nitro.mjs';
import { u as useDb, aN as rankInsignia } from '../../../../_/db.mjs';
import { i as idParam } from '../../../../_/service.mjs';
import { eq } from 'drizzle-orm';
import 'unhead/server';
import '../../../../_/vue.mjs';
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
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../_/auth.mjs';
import '../../../../_/member-admin.mjs';
import '../../../../_/people.mjs';

const insignia_get = defineEventHandler(async (event) => {
  const [row] = await useDb().select().from(rankInsignia).where(eq(rankInsignia.rankId, idParam(event)));
  if (!row) throw createError({ statusCode: 404, statusMessage: "Kein Abzeichen" });
  setResponseHeaders(event, {
    "Content-Type": row.mime,
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    "X-Content-Type-Options": "nosniff"
  });
  return Buffer.from(row.data, "base64");
});

export { insignia_get as default };
//# sourceMappingURL=insignia.get.mjs.map
