import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../_/auth.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { f as endMission } from '../../../../_/mission-actions.mjs';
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

const Body = z.object({
  aborted: z.boolean(),
  reason: z.string().max(512).default(""),
  hours: z.enum(["normal", "none", "partial", "core_inf"]).nullable().default(null)
});
const end_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => endMission(useDb(), viewerOf(auth), idParam(event), body));
});

export { end_post as default };
//# sourceMappingURL=end.post.mjs.map
