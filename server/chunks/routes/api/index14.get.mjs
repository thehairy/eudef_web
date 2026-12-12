import { d as defineEventHandler, r as requireMember, B as getValidatedQuery, pm as loadInbox, u as useDb } from '../../nitro/nitro.mjs';
import { z } from 'zod';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const Query = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) });
const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const { limit } = await getValidatedQuery(event, Query.parse);
  return loadInbox(useDb(), { id: auth.memberId, callsign: auth.card.callsign }, { limit, readOnly: !!auth.viewAs });
});

export { index_get as default };
//# sourceMappingURL=index14.get.mjs.map
