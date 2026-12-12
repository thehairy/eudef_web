import { d as defineEventHandler, r as requireMember, X as setHeader, bj as getQuery, G as createError, u as useDb } from '../../nitro/nitro.mjs';
import { r as runService } from '../../_/service.mjs';
import { o as ownYearReview } from '../../_/year-review.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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

const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  setHeader(event, "cache-control", "no-store");
  const preview = getQuery(event).preview === "1";
  if (preview && !auth.card.isSuperuser) throw createError({ statusCode: 403, statusMessage: "Vorschau nur f\xFCr Superuser" });
  return runService(() => ownYearReview(useDb(), auth.memberId, { preview }));
});

export { index_get as default };
//# sourceMappingURL=index21.get.mjs.map
