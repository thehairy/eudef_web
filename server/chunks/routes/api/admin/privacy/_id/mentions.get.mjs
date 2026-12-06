import { d as defineEventHandler, c as createError } from '../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, i as idParam } from '../../../../../_/service.mjs';
import { u as useDb, s as deletionRequest, m as member } from '../../../../../_/db.mjs';
import { t as textMentions } from '../../../../../_/privacy.mjs';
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
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../../../../_/auth.mjs';
import '../../../../../_/member-admin.mjs';
import '../../../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../../_/privacy2.mjs';

const mentions_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  const db = useDb();
  const [r] = await db.select({ name: member.callsign, status: deletionRequest.status }).from(deletionRequest).innerJoin(member, eq(member.id, deletionRequest.memberId)).where(eq(deletionRequest.id, idParam(event)));
  if (!r || r.status !== "open") throw createError({ statusCode: 404, statusMessage: "Kein offener L\xF6schauftrag" });
  return textMentions(db, r.name);
});

export { mentions_get as default };
//# sourceMappingURL=mentions.get.mjs.map
