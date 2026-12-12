import { d as defineEventHandler, u as useDb, eP as deletionRequest, aj as member, G as createError, eQ as textMentions } from '../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, i as idParam } from '../../../../../_/service.mjs';
import { eq } from 'drizzle-orm';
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

const mentions_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  const db = useDb();
  const [r] = await db.select({ name: member.callsign, status: deletionRequest.status }).from(deletionRequest).innerJoin(member, eq(member.id, deletionRequest.memberId)).where(eq(deletionRequest.id, idParam(event)));
  if (!r || r.status !== "open") throw createError({ statusCode: 404, statusMessage: "Kein offener L\xF6schauftrag" });
  return textMentions(db, r.name);
});

export { mentions_get as default };
//# sourceMappingURL=mentions.get.mjs.map
