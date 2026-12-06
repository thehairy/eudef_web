import { d as defineEventHandler, r as readValidatedBody } from '../../nitro/nitro.mjs';
import { r as requireMember } from '../../_/auth.mjs';
import { r as runService } from '../../_/service.mjs';
import { u as useDb } from '../../_/db.mjs';
import { z } from 'zod';
import { r as requestLeave } from '../../_/member-admin.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../_/people.mjs';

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
//# sourceMappingURL=index.post.mjs.map
