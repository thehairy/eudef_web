import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, lO as saveAvailability, u as useDb, lP as INTERVIEW_MAX_WINDOWS } from '../../../nitro/nitro.mjs';
import { r as runService } from '../../../_/service.mjs';
import { z } from 'zod';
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

const Body = z.object({
  windows: z.array(z.object({
    weekday: z.number().int().min(1).max(7),
    startMinute: z.number().int().min(0).max(1440),
    endMinute: z.number().int().min(0).max(1440)
  })).max(INTERVIEW_MAX_WINDOWS),
  blockedDays: z.array(z.iso.date()).max(120).optional().default([])
});
const availability_put = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "member.onboard");
  const body = await readValidatedBody(event, Body.parse);
  await runService(() => saveAvailability(useDb(), auth.memberId, body));
  return { ok: true };
});

export { availability_put as default };
//# sourceMappingURL=availability.put.mjs.map
