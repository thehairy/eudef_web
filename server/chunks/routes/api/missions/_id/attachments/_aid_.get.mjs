import { d as defineEventHandler, r as requireMember, u as useDb, ph as loadAttachment, G as createError, k7 as setResponseHeaders, p3 as attachmentHeaders } from '../../../../../nitro/nitro.mjs';
import { i as idParam } from '../../../../../_/service.mjs';
import { h as hiddenRefsFor } from '../../../../../_/briefing-visibility.mjs';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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

const _aid__get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const db = useDb();
  const row = await loadAttachment(db, idParam(event), idParam(event, "aid"));
  if (row && (await hiddenRefsFor(db, idParam(event), auth)).has(row.ref)) throw createError({ statusCode: 404, statusMessage: "Keine Anlage" });
  if (!row) throw createError({ statusCode: 404, statusMessage: "Keine Anlage" });
  setResponseHeaders(event, attachmentHeaders(row));
  return row.data;
});

export { _aid__get as default };
//# sourceMappingURL=_aid_.get.mjs.map
