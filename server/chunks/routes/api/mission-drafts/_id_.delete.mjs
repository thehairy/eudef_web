import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { i as idParam } from '../../../_/service.mjs';
import { d as deleteDraft } from '../../../_/mission-drafts.mjs';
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
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';

const _id__delete = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "mission.create");
  return { ok: await deleteDraft(useDb(), auth.memberId, idParam(event)) };
});

export { _id__delete as default };
//# sourceMappingURL=_id_.delete.mjs.map
