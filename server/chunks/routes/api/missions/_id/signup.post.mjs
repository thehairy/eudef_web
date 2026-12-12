import { d as defineEventHandler, r as requireMember, a as readValidatedBody, o$ as setSignup, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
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

const Body = z.object({ status: z.enum(["yes", "later", "no"]), comment: z.string().max(512).optional(), dlcConfirmed: z.boolean().optional() });
const signup_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  await runService(() => setSignup(useDb(), viewerOf(auth), idParam(event), body));
  return { ok: true };
});

export { signup_post as default };
//# sourceMappingURL=signup.post.mjs.map
