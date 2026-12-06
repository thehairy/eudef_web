import { d as defineEventHandler } from '../../nitro/nitro.mjs';
import { e as requirePermission } from '../../_/auth.mjs';
import { u as useDb } from '../../_/db.mjs';
import { l as listDrafts } from '../../_/mission-drafts.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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
import '../../_/member-admin.mjs';
import '../../_/people.mjs';

const index_get = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "mission.create");
  return listDrafts(useDb(), auth.memberId);
});

export { index_get as default };
//# sourceMappingURL=index6.get.mjs.map
