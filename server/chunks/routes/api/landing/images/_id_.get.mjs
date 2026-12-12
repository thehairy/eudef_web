import { d as defineEventHandler, u as useDb, G as createError, iq as setResponseHeaders } from '../../../../nitro/nitro.mjs';
import { i as idParam } from '../../../../_/service.mjs';
import { a as loadLandingImage } from '../../../../_/landing.mjs';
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

const _id__get = defineEventHandler(async (event) => {
  const row = await loadLandingImage(useDb(), idParam(event));
  if (!row) throw createError({ statusCode: 404, statusMessage: "Kein Bild" });
  setResponseHeaders(event, {
    "Content-Type": row.mime,
    // Bilder ändern sich nie (neues Bild = neue ID)
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff"
  });
  return row.data;
});

export { _id__get as default };
//# sourceMappingURL=_id_.get.mjs.map
