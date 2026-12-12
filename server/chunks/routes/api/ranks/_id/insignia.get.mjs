import { d as defineEventHandler, u as useDb, aB as rank, dz as loadUpload, G as createError, iq as setResponseHeaders } from '../../../../nitro/nitro.mjs';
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

const insignia_get = defineEventHandler(async (event) => {
  const db = useDb();
  const [r] = await db.select({ uploadId: rank.insigniaUploadId }).from(rank).where(eq(rank.id, idParam(event)));
  const row = await loadUpload(db, r == null ? void 0 : r.uploadId, "rank_insignia");
  if (!row) throw createError({ statusCode: 404, statusMessage: "Kein Abzeichen" });
  setResponseHeaders(event, {
    "Content-Type": row.mime,
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    "X-Content-Type-Options": "nosniff"
  });
  return row.data;
});

export { insignia_get as default };
//# sourceMappingURL=insignia.get.mjs.map
