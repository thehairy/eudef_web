import { d as defineEventHandler, Y as requirePermission, mD as offenseMessageOf, u as useDb } from '../../../../../../nitro/nitro.mjs';
import { i as idParam } from '../../../../../../_/service.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const message_get = defineEventHandler(async (event) => {
  await requirePermission(event, "person.sanctions");
  return { text: await offenseMessageOf(useDb(), idParam(event), idParam(event, "recordId")) };
});

export { message_get as default };
//# sourceMappingURL=message.get.mjs.map
