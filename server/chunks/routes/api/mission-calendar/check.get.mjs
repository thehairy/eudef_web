import { d as defineEventHandler, Y as requirePermission, B as getValidatedQuery, u as useDb } from '../../../nitro/nitro.mjs';
import { v as viewerOf } from '../../../_/service.mjs';
import { z } from 'zod';
import { c as checkMissionSlot } from '../../../_/mission-calendar.mjs';
import { a as PlanSlotSchema } from '../../../_/mission-calendar-input.mjs';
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

const Query = PlanSlotSchema.extend({ missionId: z.coerce.number().int().positive().optional() });
const check_get = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "mission.create");
  const q = await getValidatedQuery(event, Query.safeParse);
  if (!q.success) return { problems: [] };
  return checkMissionSlot(useDb(), viewerOf(auth), q.data);
});

export { check_get as default };
//# sourceMappingURL=check.get.mjs.map
