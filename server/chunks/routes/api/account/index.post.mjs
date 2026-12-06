import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../_/auth.mjs';
import { r as runService } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { r as requestDeletion } from '../../../_/privacy.mjs';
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
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../_/privacy2.mjs';

const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event, ["member", "discharged"]);
  await runService(() => requestDeletion(useDb(), auth.memberId));
  return { ok: true };
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
