import { d as defineEventHandler, r as requireMember, u as useDb } from '../../nitro/nitro.mjs';
import { l as loadGlobalBriefingTemplates, a as loadOwnBriefingTemplates } from '../../_/briefing-templates.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const db = useDb();
  const [global, own] = await Promise.all([loadGlobalBriefingTemplates(db), loadOwnBriefingTemplates(db, auth.memberId)]);
  return { global: global.templates, own, canEditGlobal: auth.permissions.includes("slots.templates") };
});

export { index_get as default };
//# sourceMappingURL=index2.get.mjs.map
