import { d as defineEventHandler, r as requireMember, u as useDb, p as pendingAars, e as pendingFeedback, o as openCandidateReviews } from '../../../nitro/nitro.mjs';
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

const pending_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const db = useDb();
  const [aars, feedback, candidates] = await Promise.all([pendingAars(db, { hauptzeusId: auth.memberId }), pendingFeedback(db, auth.memberId), openCandidateReviews(db, auth.memberId)]);
  return { aars, feedback, candidates };
});

export { pending_get as default };
//# sourceMappingURL=pending.get.mjs.map
