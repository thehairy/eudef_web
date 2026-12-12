import { d as defineEventHandler, r as requireMember, B as getValidatedQuery, cb as creditsStatement, u as useDb } from '../../../nitro/nitro.mjs';
import { z } from 'zod';
import 'unhead/server';
import '../../../_/vue.mjs';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const Query = z.object({
  page: z.coerce.number().int().min(1).max(1e4).default(1),
  quelle: z.string().regex(/^[a-z]{1,24}$/).optional()
});
const statement_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const q = await getValidatedQuery(event, Query.parse);
  return creditsStatement(useDb(), auth.memberId, { page: q.page, source: q.quelle });
});

export { statement_get as default };
//# sourceMappingURL=statement.get.mjs.map
