import { d as defineEventHandler, nA as loadMissionCover, u as useDb, G as createError, r as requireMember, iq as setResponseHeaders } from '../../../../nitro/nitro.mjs';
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

const cover_get = defineEventHandler(async (event) => {
  const row = await loadMissionCover(useDb(), idParam(event));
  if (!row) throw createError({ statusCode: 404, statusMessage: "Kein Missionsbild" });
  if (!row.public) await requireMember(event);
  setResponseHeaders(event, {
    "Content-Type": row.mime,
    // Neue Bilder bekommen eine neue Adresse (?v=Upload-ID), deshalb darf lange gecacht werden
    "Cache-Control": `${row.public ? "public" : "private"}, max-age=31536000, immutable`,
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff"
  });
  return row.data;
});

export { cover_get as default };
//# sourceMappingURL=cover.get.mjs.map
