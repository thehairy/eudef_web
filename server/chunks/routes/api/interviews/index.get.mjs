import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { o as requireAuth } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { e as candidateView } from '../../../_/interviews.mjs';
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

const index_get = defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ["guest", "claim_pending", "locked"]);
  return candidateView(useDb(), auth.discordId);
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
