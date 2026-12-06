import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../_/auth.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { z } from 'zod';
import { am as imposeOffense } from '../../../../_/aar.mjs';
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
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../_/member-admin.mjs';
import '../../../../_/people.mjs';
import '../../../../_/rank-times.mjs';
import '../../../../_/records.mjs';
import '../../../../_/unlock.mjs';

const Body = z.object({
  offenseId: z.number().int().positive(),
  ref: z.string().regex(/^([mo]:\d+)?$/).default(""),
  reason: z.string().max(1024).default(""),
  penalties: z.array(z.object({
    code: z.string().max(8),
    hours: z.number().positive().max(999).optional(),
    areaId: z.number().int().positive().nullable().optional(),
    weeks: z.number().int().min(0).max(520).optional(),
    noEarly: z.boolean().optional(),
    days: z.number().int().positive().max(3650).optional(),
    events: z.number().int().positive().max(100).optional(),
    roleIds: z.array(z.number().int().positive()).max(100).optional(),
    rankId: z.number().int().positive().optional()
  })).max(20)
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  return runService(() => db.transaction((tx) => imposeOffense(tx, viewerOf(auth), idParam(event), {
    offenseId: body.offenseId,
    missionId: body.ref.startsWith("m:") ? Number(body.ref.slice(2)) : null,
    operationId: body.ref.startsWith("o:") ? Number(body.ref.slice(2)) : null,
    reason: body.reason,
    penalties: body.penalties
  })));
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
