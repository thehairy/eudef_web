import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../_/auth.mjs';
import { r as runService, i as idParam } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { w as withdrawLeave } from '../../../_/member-admin.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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
import '../../../_/people.mjs';

const index_delete = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  await runService(() => withdrawLeave(useDb(), auth.memberId, idParam(event)));
  return { ok: true };
});

export { index_delete as default };
//# sourceMappingURL=index.delete.mjs.map
