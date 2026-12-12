import { d as defineEventHandler, r as requireMember, u as useDb, pv as featureEnabled, G as createError, q9 as myOpenTickets } from '../../../nitro/nitro.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const open_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const db = useDb();
  if (!await featureEnabled(db, "dashboard.tickets", { id: auth.memberId, isSuperuser: auth.card.isSuperuser })) {
    throw createError({ statusCode: 404, statusMessage: "Nicht gefunden" });
  }
  return myOpenTickets(db, auth.memberId);
});

export { open_get as default };
//# sourceMappingURL=open.get.mjs.map
