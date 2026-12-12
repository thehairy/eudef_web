import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
import { z } from 'zod';
import { s as setActivityExempt } from '../../../../_/member-activity.mjs';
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

const Body = z.object({ exempt: z.boolean(), reason: z.string().max(255).default("") });
const activityExempt_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.activity");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => setActivityExempt(useDb(), actorOf(auth), idParam(event), body.exempt, body.reason));
});

export { activityExempt_post as default };
//# sourceMappingURL=activity-exempt.post.mjs.map
