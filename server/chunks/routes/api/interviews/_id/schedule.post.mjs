import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { i as idParam, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { s as scheduleInterview } from '../../../../_/interviews.mjs';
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
import '../../../../_/member-admin.mjs';
import '../../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';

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
