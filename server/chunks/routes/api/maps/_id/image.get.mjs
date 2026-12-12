import { d as defineEventHandler, u as useDb, aR as catalogMap, dz as loadUpload, G as createError, iq as setResponseHeaders } from '../../../../nitro/nitro.mjs';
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

const image_get = defineEventHandler(async (event) => {
  const db = useDb();
  const [m] = await db.select({ uploadId: catalogMap.imageUploadId }).from(catalogMap).where(eq(catalogMap.id, idParam(event)));
  const row = await loadUpload(db, m == null ? void 0 : m.uploadId, "map_image");
  if (!row) throw createError({ statusCode: 404, statusMessage: "Kein Kartenbild" });
  setResponseHeaders(event, {
    "Content-Type": row.mime,
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff"
  });
  return row.data;
});

export { image_get as default };
//# sourceMappingURL=image.get.mjs.map
