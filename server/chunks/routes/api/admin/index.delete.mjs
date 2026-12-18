import { d as defineEventHandler, Y as requirePermission, u as useDb } from '../../../nitro/nitro.mjs';
import { a as actorOf } from '../../../_/service.mjs';
import { r as resetGlobalBriefingTemplates } from '../../../_/briefing-templates.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const index_delete = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "slots.templates");
  return resetGlobalBriefingTemplates(useDb(), actorOf(auth));
});

export { index_delete as default };
//# sourceMappingURL=index.delete.mjs.map
