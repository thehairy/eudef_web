import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { o as requireAuth } from '../../../../_/auth.mjs';
import { r as runService } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { b as cancelByCandidate } from '../../../../_/interviews.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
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
import '../../../../_/member-admin.mjs';
import '../../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';

const Body = z.object({ reason: z.string().max(500).optional().default("") });
const cancel_post = defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ["guest", "claim_pending", "locked"]);
  const { reason } = await readValidatedBody(event, Body.parse);
  await runService(() => cancelByCandidate(useDb(), auth.discordId, reason));
  return { ok: true };
});

export { cancel_post as default };
//# sourceMappingURL=cancel.post.mjs.map
