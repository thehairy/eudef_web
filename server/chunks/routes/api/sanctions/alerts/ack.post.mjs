import { d as defineEventHandler, c as createError, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../_/auth.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { aP as seesAbsenceAlerts, aQ as ackAbsenceAlert } from '../../../../_/aar.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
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
import '../../../../_/member-admin.mjs';
import '../../../../_/people.mjs';
import '../../../../_/rank-times.mjs';
import '../../../../_/records.mjs';
import '../../../../_/unlock.mjs';

const Body = z.object({ memberId: z.number().int().positive(), signature: z.string().max(128) });
const ack_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  if (!seesAbsenceAlerts(auth.permissions)) throw createError({ statusCode: 403, statusMessage: "Fehlende Berechtigung" });
  const body = await readValidatedBody(event, Body.parse);
  await ackAbsenceAlert(useDb(), actorOf(auth), body.memberId, body.signature);
  return { ok: true };
});

export { ack_post as default };
//# sourceMappingURL=ack.post.mjs.map
