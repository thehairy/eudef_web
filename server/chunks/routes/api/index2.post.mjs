import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, na as createCandidate, u as useDb } from '../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../_/service.mjs';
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

const Body = z.object({
  callsign: z.string().trim().min(1, "Bitte Name / Callsign angeben.").max(64),
  discord: z.string().trim().max(128).optional().default(""),
  joinedOn: z.iso.date().nullish(),
  recruitedBy: z.string().trim().max(128).optional().default(""),
  orgUnitId: z.number().int().positive().nullish()
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "member.onboard");
  const body = await readValidatedBody(event, Body.parse);
  const id = await runService(() => createCandidate(useDb(), actorOf(auth), body));
  return { id };
});

export { index_post as default };
//# sourceMappingURL=index2.post.mjs.map
