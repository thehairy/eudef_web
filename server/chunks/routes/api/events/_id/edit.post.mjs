import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, lw as editEvent, u as useDb } from '../../../../nitro/nitro.mjs';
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

const Id = z.number().int().positive();
const Hm = z.string().regex(/^(\d{1,2}:\d{2})?$/);
const Body = z.object({
  start: Hm,
  end: Hm,
  factor: z.string().max(10).default("1"),
  offDutyCounted: z.boolean().default(false),
  extraTraining: z.array(z.object({ areaId: Id, hours: z.number().positive().max(100) })).max(20).default([]),
  notes: z.string().max(5e3).default(""),
  rows: z.array(z.object({ memberId: Id, roleId: Id.nullable(), role: z.string().max(64).default(""), areaId: Id, from: Hm.default(""), to: Hm.default(""), slot: z.union([z.object({ id: Id }), z.object({ group: z.number().int().min(0).max(1e3) })]).nullable().optional() })).max(300),
  absences: z.array(z.object({ memberId: Id, status: z.enum(["unexcused", "excused"]), reason: z.string().max(512).default("") })).max(300).default([])
});
const edit_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "event.edit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => editEvent(useDb(), viewerOf(auth), idParam(event), body));
});

export { edit_post as default };
//# sourceMappingURL=edit.post.mjs.map
