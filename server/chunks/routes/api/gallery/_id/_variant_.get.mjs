import { d as defineEventHandler, r as requireMember, H as getRouterParam, G as createError, lD as loadGalleryFile, u as useDb, iq as setResponseHeaders } from '../../../../nitro/nitro.mjs';
import { i as idParam, v as viewerOf } from '../../../../_/service.mjs';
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

const _variant__get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const variant = getRouterParam(event, "variant");
  if (variant !== "large" && variant !== "thumb") throw createError({ statusCode: 404, statusMessage: "Nicht gefunden" });
  const f = await loadGalleryFile(useDb(), viewerOf(auth), idParam(event), variant);
  if (!f) throw createError({ statusCode: 404, statusMessage: "Kein Bild" });
  setResponseHeaders(event, {
    "Content-Type": f.mime,
    // Ausgeblendete und gelöschte Bilder nicht lange im Cache halten, sichtbare ein Jahr
    "Cache-Control": f.status === "visible" ? "private, max-age=31536000, immutable" : "private, no-store",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff"
  });
  return f.data;
});

export { _variant__get as default };
//# sourceMappingURL=_variant_.get.mjs.map
