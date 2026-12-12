import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, m4 as updateAssignment, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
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
  careerId: z.number().int().positive(),
  postIds: z.array(z.number().int().positive()).max(50),
  orgUnitId: z.number().int().positive().nullable(),
  date: z.iso.date().nullish(),
  note: z.string().max(2e3).optional(),
  confirm: z.boolean().optional()
});
const assignment_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.career");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => updateAssignment(useDb(), actorOf(auth), idParam(event), body));
});

export { assignment_post as default };
//# sourceMappingURL=assignment.post.mjs.map
