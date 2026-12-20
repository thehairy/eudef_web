import { G as GroupsSchema } from '../../../../_/mission-schemas.mjs';
import { d as defineEventHandler, r as requireMember, a as readValidatedBody, r9 as previewSlotEdit, u as useDb, ra as saveSlotEdit } from '../../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { z } from 'zod';
import 'unhead/server';
import '../../../../_/vue.mjs';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const Body = z.object({ groups: GroupsSchema, limitsOverridden: z.boolean(), limitsFree: z.boolean().optional(), announce: z.boolean().default(false), approvalNote: z.string().max(1e3).optional(), preview: z.boolean().default(false) });
const slots_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  const input = { ...body, groups: body.groups };
  if (body.preview) {
    const r = await runService(() => previewSlotEdit(useDb(), viewerOf(auth), idParam(event), input));
    return { review: r.review, limitErrors: r.limitErrors, limitHints: r.limitHints, needsApproval: r.needsApproval, approvalIssues: r.approvalIssues };
  }
  return runService(() => saveSlotEdit(useDb(), viewerOf(auth), idParam(event), input));
});

export { slots_post as default };
//# sourceMappingURL=slots.post.mjs.map
