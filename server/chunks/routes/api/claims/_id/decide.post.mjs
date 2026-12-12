import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, iv as decideClaim, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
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

const Body = z.object({ accept: z.boolean(), memberId: z.number().int().positive().nullish() });
const decide_post = defineEventHandler(async (event) => {
  var _a;
  const auth = await requirePermission(event, "person.discord");
  const body = await readValidatedBody(event, Body.parse);
  const res = await runService(() => decideClaim(useDb(), actorOf(auth), idParam(event), body));
  return { ok: true, memberId: (_a = res == null ? void 0 : res.memberId) != null ? _a : null };
});

export { decide_post as default };
//# sourceMappingURL=decide.post.mjs.map
