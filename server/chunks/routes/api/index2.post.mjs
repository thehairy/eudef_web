import { d as defineEventHandler, r as requireMember, a as readValidatedBody, nP as requestLeave, u as useDb } from '../../nitro/nitro.mjs';
import { r as runService } from '../../_/service.mjs';
import { z } from 'zod';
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

const Body = z.object({
  fromOn: z.iso.date().nullable(),
  toOn: z.iso.date().nullish(),
  reason: z.string().max(255).optional().default("")
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  const id = await runService(() => {
    var _a;
    return requestLeave(useDb(), auth.memberId, { fromOn: body.fromOn, toOn: (_a = body.toOn) != null ? _a : null, reason: body.reason });
  });
  return { id };
});

export { index_post as default };
//# sourceMappingURL=index2.post.mjs.map
