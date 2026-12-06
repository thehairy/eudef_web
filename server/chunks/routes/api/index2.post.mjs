import { d as defineEventHandler, r as readValidatedBody } from '../../nitro/nitro.mjs';
import { e as requirePermission } from '../../_/auth.mjs';
import { r as runService, a as actorOf } from '../../_/service.mjs';
import { u as useDb } from '../../_/db.mjs';
import { z } from 'zod';
import { o as createCandidate } from '../../_/member-admin.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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
import '../../_/people.mjs';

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
