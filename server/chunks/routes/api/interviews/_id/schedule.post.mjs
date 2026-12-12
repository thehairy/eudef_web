import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, lN as scheduleInterview, u as useDb } from '../../../../nitro/nitro.mjs';
import { i as idParam, r as runService, a as actorOf } from '../../../../_/service.mjs';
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

const Body = z.object({ at: z.iso.datetime() });
const schedule_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "member.onboard");
  const id = idParam(event);
  const { at } = await readValidatedBody(event, Body.parse);
  await runService(() => scheduleInterview(useDb(), actorOf(auth), id, at));
  return { ok: true };
});

export { schedule_post as default };
//# sourceMappingURL=schedule.post.mjs.map
