import { d as defineEventHandler, Y as requirePermission, u as useDb } from '../../../nitro/nitro.mjs';
import { t as templateData } from '../../../_/mission-admin.mjs';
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
import '../../../_/radio.mjs';

const templates_get = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "slots.own");
  return templateData(useDb(), auth.memberId);
});

export { templates_get as default };
//# sourceMappingURL=templates.get.mjs.map
