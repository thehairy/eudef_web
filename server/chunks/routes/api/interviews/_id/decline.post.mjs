import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { i as idParam, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { d as declineInterview } from '../../../../_/interviews.mjs';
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

const Body = z.object({ reason: z.string().trim().min(1, "Bitte gib einen Grund an.").max(500) });
const decline_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "member.onboard");
  const id = idParam(event);
  const { reason } = await readValidatedBody(event, Body.parse);
  await runService(() => declineInterview(useDb(), actorOf(auth), id, reason));
  return { ok: true };
});

export { decline_post as default };
//# sourceMappingURL=decline.post.mjs.map
