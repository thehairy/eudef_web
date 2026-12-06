import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { r as rejectMission } from '../../../../_/mission-actions.mjs';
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

const Body = z.object({ reason: z.string().max(1e3) });
const reject_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "mission.approve");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => rejectMission(useDb(), viewerOf(auth), idParam(event), body.reason));
});

export { reject_post as default };
//# sourceMappingURL=reject.post.mjs.map
