import { G as GroupsSchema } from '../../../../_/mission-schemas.mjs';
import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../_/auth.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { p as previewSlotEdit, m as saveSlotEdit } from '../../../../_/mission-actions.mjs';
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

const Body = z.object({ groups: GroupsSchema, limitsOverridden: z.boolean(), announce: z.boolean().default(false), preview: z.boolean().default(false) });
const slots_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  const input = { ...body, groups: body.groups };
  if (body.preview) {
    const r = await runService(() => previewSlotEdit(useDb(), viewerOf(auth), idParam(event), input));
    return { review: r.review, limitErrors: r.limitErrors, needsApproval: r.needsApproval, approvalIssues: r.approvalIssues };
  }
  return runService(() => saveSlotEdit(useDb(), viewerOf(auth), idParam(event), input));
});

export { slots_post as default };
//# sourceMappingURL=slots.post.mjs.map
