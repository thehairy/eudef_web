import { d as defineEventHandler } from '../../../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../../../_/auth.mjs';
import { u as useDb } from '../../../../../../_/db.mjs';
import { i as idParam } from '../../../../../../_/service.mjs';
import { ai as offenseMessageOf } from '../../../../../../_/aar.mjs';
import 'unhead/server';
import '../../../../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import '@iconify/utils';
import 'consola';
import 'drizzle-orm';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../../../_/member-admin.mjs';
import '../../../../../../_/people.mjs';
import '../../../../../../_/rank-times.mjs';
import '../../../../../../_/records.mjs';
import '../../../../../../_/unlock.mjs';

const message_get = defineEventHandler(async (event) => {
  await requirePermission(event, "person.sanctions");
  return { text: await offenseMessageOf(useDb(), idParam(event), idParam(event, "recordId")) };
});

export { message_get as default };
//# sourceMappingURL=message.get.mjs.map
