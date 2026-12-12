import { d as defineEventHandler, r as requireMember, pE as seesAbsenceAlerts, G as createError, a as readValidatedBody, pF as ackAbsenceAlert, u as useDb } from '../../../../nitro/nitro.mjs';
import { a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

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
