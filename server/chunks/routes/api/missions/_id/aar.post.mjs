import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../_/auth.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { as as publishAar } from '../../../../_/aar.mjs';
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
import '../../../../_/rank-times.mjs';
import '../../../../_/records.mjs';
import '../../../../_/unlock.mjs';

const Id = z.number().int().positive();
const Hm = z.string().regex(/^(\d{1,2}:\d{2})?$/);
const Body = z.object({
  result: z.enum(["fulfilled", "partial", "failed"]).nullable(),
  summary: z.string().max(5e3).default(""),
  timeline: z.array(z.object({ time: z.string().max(5), text: z.string().max(512) })).max(100).default([]),
  start: Hm,
  end: Hm,
  factor: z.string().max(10).default("1"),
  seats: z.array(z.object({
    memberId: Id,
    slotId: Id.nullable(),
    newSlot: z.object({ groupId: Id, roleId: Id }).nullable().default(null),
    areaId: Id.nullable().default(null),
    from: Hm.default(""),
    to: Hm.default("")
  })).max(300),
  absences: z.array(z.object({ memberId: Id, status: z.enum(["unexcused", "excused"]), reason: z.string().max(512).default("") })).max(500).default([]),
  extraTraining: z.array(z.object({ areaId: Id, hours: z.number().positive().max(100) })).max(20).default([]),
  pronounce: z.array(Id).max(100).default([]),
  propose: z.array(Id).max(300).default([]),
  abort: z.object({ hours: z.enum(["normal", "none", "partial", "core_inf"]).nullable(), reason: z.string().max(512).default("") }).nullable().default(null)
});
const aar_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => publishAar(useDb(), viewerOf(auth), idParam(event), body));
});

export { aar_post as default };
//# sourceMappingURL=aar.post.mjs.map
