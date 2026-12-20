import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../nitro/nitro.mjs';
import { a as actorOf } from '../../../_/service.mjs';
import { z } from 'zod';
import { s as saveGlobalBriefingTemplates } from '../../../_/briefing-templates.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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

const Body = z.object({ templates: z.object({ blocks: z.array(z.unknown()).max(200), phases: z.array(z.unknown()).max(50), layouts: z.array(z.unknown()).max(30).optional(), layoutDefaults: z.record(z.string(), z.unknown()).optional() }) });
const index_put = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "slots.templates");
  const body = await readValidatedBody(event, Body.parse);
  return saveGlobalBriefingTemplates(useDb(), actorOf(auth), body.templates);
});

export { index_put as default };
//# sourceMappingURL=index3.put.mjs.map
