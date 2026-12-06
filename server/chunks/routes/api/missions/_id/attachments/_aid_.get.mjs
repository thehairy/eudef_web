import { d as defineEventHandler, c as createError, m as setResponseHeaders } from '../../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../../_/auth.mjs';
import { u as useDb } from '../../../../../_/db.mjs';
import { i as idParam } from '../../../../../_/service.mjs';
import { l as loadAttachment } from '../../../../../_/briefing-attachments.mjs';
import 'unhead/server';
import '../../../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import '@iconify/utils';
import 'consola';
import 'drizzle-orm';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../../_/member-admin.mjs';
import '../../../../../_/people.mjs';
import '../../../../../_/aar.mjs';
import '../../../../../_/rank-times.mjs';
import '../../../../../_/records.mjs';
import '../../../../../_/unlock.mjs';

const _aid__get = defineEventHandler(async (event) => {
  await requireMember(event);
  const row = await loadAttachment(useDb(), idParam(event), idParam(event, "aid"));
  if (!row) throw createError({ statusCode: 404, statusMessage: "Keine Anlage" });
  setResponseHeaders(event, {
    "Content-Type": row.mime,
    "Cache-Control": "private, max-age=86400",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff"
  });
  return Buffer.from(row.data, "base64");
});

export { _aid__get as default };
//# sourceMappingURL=_aid_.get.mjs.map
