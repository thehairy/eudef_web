import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, lM as declineInterview, u as useDb } from '../../../../nitro/nitro.mjs';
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
