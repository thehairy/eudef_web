import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, a9 as saveAreas, u as useDb } from '../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../_/service.mjs';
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
//# sourceMappingURL=index2.post.mjs.map
