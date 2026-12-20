import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { c as contactInactive } from '../../../../_/member-activity.mjs';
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
  memberIds: z.array(z.number().int().positive()).min(1).max(500),
  zusatz: z.string().max(1500).default("")
});
const contact_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.activity");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => contactInactive(useDb(), actorOf(auth), body.memberIds, body.zusatz));
});

export { contact_post as default };
//# sourceMappingURL=contact.post.mjs.map
