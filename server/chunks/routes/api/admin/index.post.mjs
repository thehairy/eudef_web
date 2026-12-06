import { d as defineEventHandler, r as readValidatedBody } from '../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../_/auth.mjs';
import { r as runService, a as actorOf } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { z } from 'zod';
import { s as saveAreas } from '../../../_/aar.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../_/rank-times.mjs';
import '../../../_/records.mjs';
import '../../../_/unlock.mjs';

const Body = z.object({
  trainerFactor: z.number().min(0).max(2),
  areas: z.array(z.object({
    id: z.number().int().positive().nullable(),
    code: z.string().max(16),
    name: z.string().max(64),
    color: z.string().max(7),
    transfers: z.array(z.object({ toAreaId: z.number().int(), factor: z.number() })).max(50)
  })).max(50),
  /** Ausdrücklich gelöschte Bereiche; fehlende bleiben bestehen */
  removed: z.array(z.number().int().positive()).max(50).default([])
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "slots.templates");
  const body = await readValidatedBody(event, Body.parse);
  await runService(() => saveAreas(useDb(), actorOf(auth), body));
  return { ok: true };
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
