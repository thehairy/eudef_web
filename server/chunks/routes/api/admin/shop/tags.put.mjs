import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, gc as saveTags, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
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

const Body = z.object({
  tags: z.array(z.object({ id: z.number().int().positive().nullable(), name: z.string().max(48) })).max(100),
  removed: z.array(z.number().int().positive()).max(100)
});
const tags_put = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "shop.catalog");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => saveTags(useDb(), actorOf(auth), body));
});

export { tags_put as default };
//# sourceMappingURL=tags.put.mjs.map
