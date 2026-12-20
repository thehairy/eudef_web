import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb } from '../../nitro/nitro.mjs';
import { r as runService, v as viewerOf } from '../../_/service.mjs';
import { f as createPlan } from '../../_/mission-calendar.mjs';
import { P as PlanFieldsSchema, a as PlanSlotSchema } from '../../_/mission-calendar-input.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../_/mission-admin.mjs';
import '../../_/radio.mjs';

const Body = PlanFieldsSchema.extend(PlanSlotSchema.shape);
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => createPlan(useDb(), viewerOf(auth), body));
});

export { index_post as default };
//# sourceMappingURL=index4.post.mjs.map
