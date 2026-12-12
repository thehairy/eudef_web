import { d as defineEventHandler, Y as requirePermission, ma as dossierAccess, G as createError, a as readValidatedBody, mJ as setMemberMilestone, u as useDb } from '../../../../nitro/nitro.mjs';
import { i as idParam, r as runService, a as actorOf } from '../../../../_/service.mjs';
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

const Body = z.object({
  milestoneId: z.number().int().positive(),
  achieved: z.boolean(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().max(512).optional()
});
const milestones_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "training.milestones");
  const id = idParam(event);
  if (!dossierAccess(auth.permissions, auth.memberId === id, auth.card.isSuperuser).can.milestones) {
    throw createError({ statusCode: 403, statusMessage: "Die eigenen Meilensteine kann man nicht selbst abhaken." });
  }
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => setMemberMilestone(useDb(), actorOf(auth), id, body.milestoneId, body));
});

export { milestones_post as default };
//# sourceMappingURL=milestones.post.mjs.map
