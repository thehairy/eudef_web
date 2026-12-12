import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, po as recordBeat, bI as useRuntimeConfig } from '../../nitro/nitro.mjs';
import { z } from 'zod';
import { r as recordPresence } from '../../_/presence.mjs';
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

const body = z.object({
  active: z.boolean(),
  client: z.string().regex(/^[\w-]{8,40}$/).optional(),
  path: z.string().max(400).optional(),
  tab: z.string().max(400).nullish(),
  typing: z.boolean().optional(),
  device: z.enum(["desktop", "phone", "tablet"]).optional(),
  browser: z.string().max(40).optional(),
  os: z.string().max(40).optional(),
  viewport: z.string().max(20).optional(),
  app: z.boolean().optional(),
  build: z.string().max(80).optional(),
  errors: z.number().int().min(0).max(1e4).optional()
});
const index_post = defineEventHandler(async (event) => {
  var _a;
  const auth = await requireMember(event);
  const beat = await readValidatedBody(event, body.parse);
  const db = useDb();
  await recordPresence(db, auth.memberId, beat.active);
  const { reload } = await recordBeat(db, auth.memberId, beat, String((_a = useRuntimeConfig().app.buildId) != null ? _a : ""));
  return { ok: true, reload };
});

export { index_post as default };
//# sourceMappingURL=index5.post.mjs.map
