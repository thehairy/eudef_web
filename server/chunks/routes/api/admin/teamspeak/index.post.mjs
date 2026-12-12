import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../_/service.mjs';
import { z } from 'zod';
import { b as addTsMapping } from '../../../../_/admin.mjs';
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
  source: z.enum(["rank", "career", "post", "orgUnit", "member"]),
  sourceId: z.number().int().positive().nullable(),
  groupIds: z.array(z.string().trim().max(10)).min(1).max(50)
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "teamspeak.manage");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => addTsMapping(useDb(), { id: auth.memberId }, body));
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
