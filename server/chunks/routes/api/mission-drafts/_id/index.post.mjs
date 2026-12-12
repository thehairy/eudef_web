import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, ng as addDraftAttachment, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, i as idParam } from '../../../../_/service.mjs';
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

const Body = z.object({ title: z.string().max(128).default(""), data: z.string().min(1).max(43e5) });
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "mission.create");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => addDraftAttachment(useDb(), auth.memberId, idParam(event), { title: body.title, base64: body.data }));
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
