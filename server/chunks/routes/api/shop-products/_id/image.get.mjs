import { d as defineEventHandler, r as requireMember, u as useDb, cj as shopProduct, dz as loadUpload, G as createError, iq as setResponseHeaders } from '../../../../nitro/nitro.mjs';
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
  await requireMember(event);
  const db = useDb();
  const [p] = await db.select({ uploadId: shopProduct.imageUploadId }).from(shopProduct).where(eq(shopProduct.id, idParam(event)));
  const row = await loadUpload(db, p == null ? void 0 : p.uploadId, "shop_product");
  if (!row) throw createError({ statusCode: 404, statusMessage: "Kein Produktbild" });
  setResponseHeaders(event, {
    "Content-Type": row.mime,
    "Cache-Control": "private, max-age=31536000, immutable",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff"
  });
  return row.data;
});

export { image_get as default };
//# sourceMappingURL=image.get.mjs.map
