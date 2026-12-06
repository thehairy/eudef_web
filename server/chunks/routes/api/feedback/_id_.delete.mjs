import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, v as viewerOf, i as idParam } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { a as deletePersonFeedback } from '../../../_/feedback-admin.mjs';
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
import '../../../_/auth.mjs';
import 'drizzle-orm';
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';

const _id__delete = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  await runService(() => deletePersonFeedback(useDb(), viewerOf(auth), idParam(event)));
  return { ok: true };
});

export { _id__delete as default };
//# sourceMappingURL=_id_.delete.mjs.map
