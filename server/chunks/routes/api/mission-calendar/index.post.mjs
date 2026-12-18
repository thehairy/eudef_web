import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, f5 as PLAN_LIMITS } from '../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../_/service.mjs';
import { z } from 'zod';
import { p as planAction } from '../../../_/mission-calendar.mjs';
import { P as PlanFieldsSchema, a as PlanSlotSchema } from '../../../_/mission-calendar-input.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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
import '../../../_/mission-admin.mjs';
import '../../../_/radio.mjs';

const Note = z.string().max(PLAN_LIMITS.note + 20);
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("edit"), fields: PlanFieldsSchema }),
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("reject"), note: Note }),
  z.object({ action: z.literal("cancel"), note: Note.default("") }),
  PlanSlotSchema.extend({ action: z.literal("move") }),
  PlanSlotSchema.extend({ action: z.literal("retry") }),
  z.object({ action: z.literal("swap"), withId: z.number().int().positive() }),
  z.object({ action: z.literal("approveChange") }),
  z.object({ action: z.literal("rejectChange"), note: Note }),
  z.object({ action: z.literal("withdrawChange") })
]);
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => planAction(useDb(), viewerOf(auth), idParam(event), body));
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
