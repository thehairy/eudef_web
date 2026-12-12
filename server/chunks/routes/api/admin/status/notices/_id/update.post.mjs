import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../../_/service.mjs';
import { z } from 'zod';
import { a as addNoticeUpdate } from '../../../../../../_/notices.mjs';
import 'unhead/server';
import '../../../../../../_/vue.mjs';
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

const Body = z.object({ text: z.string().max(1e3), resolve: z.boolean().default(false) });
const update_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "status.manage");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => addNoticeUpdate(useDb(), actorOf(auth), idParam(event), body.text, body.resolve));
});

export { update_post as default };
//# sourceMappingURL=update.post.mjs.map
