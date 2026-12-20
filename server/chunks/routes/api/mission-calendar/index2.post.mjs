import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, f5 as PLAN_LIMITS } from '../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf } from '../../../_/service.mjs';
import { z } from 'zod';
import { a as saveBlock } from '../../../_/mission-calendar.mjs';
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
import '../../../_/mission-admin.mjs';
import '../../../_/radio.mjs';

const Body = z.object({
  id: z.number().int().positive().nullable().optional(),
  day: z.string().max(10),
  label: z.string().max(PLAN_LIMITS.blockLabel + 20),
  note: z.string().max(PLAN_LIMITS.blockNote + 20).default("")
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => saveBlock(useDb(), viewerOf(auth), body));
});

export { index_post as default };
//# sourceMappingURL=index2.post.mjs.map
