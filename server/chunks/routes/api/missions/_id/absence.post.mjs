import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { d as decideAbsence } from '../../../../_/mission-actions.mjs';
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
import '../../../../_/aar.mjs';
import '../../../../_/rank-times.mjs';
import '../../../../_/records.mjs';
import '../../../../_/unlock.mjs';
import '../../../../_/briefing.mjs';

const Body = z.object({ memberId: z.number().int().positive(), approve: z.boolean(), reason: z.string().max(512).default("") });
const absence_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "signup.offConfirm");
  const body = await readValidatedBody(event, Body.parse);
  await runService(() => decideAbsence(useDb(), viewerOf(auth), idParam(event), body.memberId, body.approve, body.reason));
  return { ok: true };
});

export { absence_post as default };
//# sourceMappingURL=absence.post.mjs.map
