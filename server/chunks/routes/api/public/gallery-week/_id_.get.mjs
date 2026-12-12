import { d as defineEventHandler, u as useDb, pt as publicWeekly, G as createError, lp as galleryImage, dz as loadUpload, iq as setResponseHeaders } from '../../../../nitro/nitro.mjs';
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

const _id__get = defineEventHandler(async (event) => {
  const db = useDb();
  const p = await publicWeekly(db);
  if (!p || p.id !== idParam(event)) throw createError({ statusCode: 404, statusMessage: "Kein Bild" });
  const [img] = await db.select({ uploadId: galleryImage.largeUploadId }).from(galleryImage).where(eq(galleryImage.id, p.id));
  const f = await loadUpload(db, img == null ? void 0 : img.uploadId, "gallery");
  if (!f) throw createError({ statusCode: 404, statusMessage: "Kein Bild" });
  setResponseHeaders(event, {
    "Content-Type": f.mime,
    "Cache-Control": "public, max-age=3600",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff"
  });
  return f.data;
});

export { _id__get as default };
//# sourceMappingURL=_id_.get.mjs.map
