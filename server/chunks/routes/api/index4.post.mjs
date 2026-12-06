import { D as DetailsSchema, G as GroupsSchema } from '../../_/mission-schemas.mjs';
import { d as defineEventHandler, r as readValidatedBody } from '../../nitro/nitro.mjs';
import { e as requirePermission } from '../../_/auth.mjs';
import { r as runService, v as viewerOf } from '../../_/service.mjs';
import { u as useDb } from '../../_/db.mjs';
import { z } from 'zod';
import { c as createMission } from '../../_/mission-create.mjs';
import { d as deleteDraft } from '../../_/mission-drafts.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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
import '../../_/member-admin.mjs';
import '../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../_/mission-actions.mjs';
import '../../_/aar.mjs';
import '../../_/rank-times.mjs';
import '../../_/records.mjs';
import '../../_/unlock.mjs';
import '../../_/briefing.mjs';
import '../../_/mission-admin.mjs';
import '../../_/briefing-attachments.mjs';

const Body = DetailsSchema.extend({
  missionId: z.number().int().positive().nullable().optional(),
  teamSetId: z.number().int().positive().nullable(),
  groups: GroupsSchema,
  limitsOverridden: z.boolean(),
  useFixedHolders: z.boolean().default(true),
  briefing: z.record(z.string(), z.unknown()).optional(),
  /** Entwurf, aus dem die Mission stammt; wird nach dem Anlegen gelöscht */
  draftId: z.number().int().positive().nullable().optional()
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "mission.create");
  const body = await readValidatedBody(event, Body.parse);
  const { draftId, ...input } = body;
  const r = await runService(() => createMission(useDb(), viewerOf(auth), { ...input, groups: input.groups }));
  if (draftId) await deleteDraft(useDb(), auth.memberId, draftId);
  return r;
});

export { index_post as default };
//# sourceMappingURL=index4.post.mjs.map
