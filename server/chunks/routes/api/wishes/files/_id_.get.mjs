import { d as defineEventHandler, r as requireMember, q0 as loadWishFile, u as useDb, G as createError, iq as setResponseHeaders } from '../../../../nitro/nitro.mjs';
import { i as idParam } from '../../../../_/service.mjs';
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
  const auth = await requireMember(event);
  const f = await loadWishFile(useDb(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser }, idParam(event));
  if (!f) throw createError({ statusCode: 404, statusMessage: "Datei nicht gefunden" });
  const inline = f.mime.startsWith("image/") || f.mime === "application/pdf";
  setResponseHeaders(event, {
    "Content-Type": f.mime === "text/plain" ? "text/plain; charset=utf-8" : f.mime,
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    "X-Content-Type-Options": "nosniff"
  });
  return f.data;
});

export { _id__get as default };
//# sourceMappingURL=_id_.get.mjs.map
