import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { p as pendingAars } from '../../../_/aar.mjs';
import { p as pendingFeedback } from '../../../_/event.mjs';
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
import '../../../_/rank-times.mjs';
import '../../../_/records.mjs';
import '../../../_/unlock.mjs';

const pending_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const db = useDb();
  const [aars, feedback] = await Promise.all([pendingAars(db, { hauptzeusId: auth.memberId }), pendingFeedback(db, auth.memberId)]);
  return { aars, feedback };
});

export { pending_get as default };
//# sourceMappingURL=pending.get.mjs.map
