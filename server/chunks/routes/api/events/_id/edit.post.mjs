import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { e as editEvent } from '../../../../_/event.mjs';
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

const Id = z.number().int().positive();
const Hm = z.string().regex(/^(\d{1,2}:\d{2})?$/);
const Body = z.object({
  start: Hm,
  end: Hm,
  factor: z.string().max(10).default("1"),
  offDutyCounted: z.boolean().default(false),
  extraTraining: z.array(z.object({ areaId: Id, hours: z.number().positive().max(100) })).max(20).default([]),
  notes: z.string().max(5e3).default(""),
  rows: z.array(z.object({ memberId: Id, roleId: Id.nullable(), role: z.string().max(64).default(""), areaId: Id, from: Hm.default(""), to: Hm.default("") })).max(300),
  absences: z.array(z.object({ memberId: Id, status: z.enum(["unexcused", "excused"]), reason: z.string().max(512).default("") })).max(300).default([]),
  promos: z.array(z.object({ memberId: Id, toRankId: Id })).max(100).default([])
});
const edit_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "event.edit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => editEvent(useDb(), viewerOf(auth), idParam(event), body));
});

export { edit_post as default };
//# sourceMappingURL=edit.post.mjs.map
