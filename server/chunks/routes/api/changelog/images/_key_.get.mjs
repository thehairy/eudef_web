import { d as defineEventHandler, ip as loadChangelogImage, H as getRouterParam, u as useDb, G as createError, iq as setResponseHeaders } from '../../../../nitro/nitro.mjs';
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

const _key__get = defineEventHandler(async (event) => {
  var _a;
  const row = await loadChangelogImage(useDb(), String((_a = getRouterParam(event, "key")) != null ? _a : ""));
  if (!row) throw createError({ statusCode: 404, statusMessage: "Kein Bild" });
  setResponseHeaders(event, {
    "Content-Type": row.mime,
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff"
  });
  return row.data;
});

export { _key__get as default };
//# sourceMappingURL=_key_.get.mjs.map
