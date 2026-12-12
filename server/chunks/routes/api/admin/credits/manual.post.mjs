import { d as defineEventHandler, a as readValidatedBody, bX as manualBooking, u as useDb } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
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

const Body = z.object({
  memberId: z.number().int().positive(),
  amount: z.number().int().min(-1e6).max(1e6),
  reason: z.string().trim().min(3, "Bitte einen Grund angeben.").max(512)
});
const manual_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => manualBooking(useDb(), actorOf(auth), body));
});

export { manual_post as default };
//# sourceMappingURL=manual.post.mjs.map
