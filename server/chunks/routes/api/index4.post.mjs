import { D as DetailsSchema, G as GroupsSchema, L as ListRadioSchema } from '../../_/mission-schemas.mjs';
import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, ph as adoptDraftAttachments, u as useDb, pi as adoptDraftCover } from '../../nitro/nitro.mjs';
import { r as runService, v as viewerOf } from '../../_/service.mjs';
import { z } from 'zod';
import { c as createMission } from '../../_/mission-create.mjs';
import { d as deleteDraft } from '../../_/mission-drafts.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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
import '../../_/mission-admin.mjs';
import '../../_/radio.mjs';
import '../../_/modset.mjs';
import '../../_/workshop.mjs';
import '../../_/landing.mjs';
import '../../_/public-mission.mjs';

const Body = DetailsSchema.extend({
  missionId: z.number().int().positive().nullable().optional(),
  teamSetId: z.number().int().positive().nullable(),
  groups: GroupsSchema,
  radio: ListRadioSchema.nullable().optional(),
  limitsOverridden: z.boolean(),
  /** „Ohne Genehmigung“ (Spezialevent) */
  limitsFree: z.boolean().default(false),
  useFixedHolders: z.boolean().default(true),
  /** Kommentar für die Genehmigung (nur wenn die Slotliste eine braucht) */
  approvalNote: z.string().max(1e3).optional(),
  briefing: z.record(z.string(), z.unknown()).optional(),
  /** Entwurf, aus dem die Mission stammt; wird nach dem Anlegen gelöscht */
  draftId: z.number().int().positive().nullable().optional()
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "mission.create");
  const body = await readValidatedBody(event, Body.parse);
  const { draftId, ...input } = body;
  const r = await runService(() => createMission(useDb(), viewerOf(auth), { ...input, groups: input.groups }));
  if (draftId) {
    await adoptDraftAttachments(useDb(), auth.memberId, draftId, r.id);
    await adoptDraftCover(useDb(), auth.memberId, draftId, r.id);
    await deleteDraft(useDb(), auth.memberId, draftId);
  }
  return r;
});

export { index_post as default };
//# sourceMappingURL=index4.post.mjs.map
