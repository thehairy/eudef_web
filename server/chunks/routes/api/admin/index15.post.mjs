import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, gs as saveRotationSettings, u as useDb, gt as ROTATION_RULES_MAX, gu as ROTATION_WAIT_MAX, gv as ROTATION_ACTIONS, gw as ROTATION_WINDOW_MAX, gx as ROTATION_STEPS, gy as ROTATION_STREAK_MAX, gz as ROTATION_SCOPES } from '../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../_/service.mjs';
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

const Ids = z.array(z.number().int().positive()).max(500);
const Rule = z.object({
  id: z.string().min(1).max(32),
  name: z.string().max(64),
  enabled: z.boolean(),
  scope: z.enum(ROTATION_SCOPES),
  streak: z.number().int().min(2).max(ROTATION_STREAK_MAX),
  skipStep: z.enum(ROTATION_STEPS),
  otherStep: z.enum(["reset", "minus"]),
  windowMissions: z.number().int().min(0).max(ROTATION_WINDOW_MAX),
  eventTypes: z.array(z.enum(["main_event", "off_duty", "drill", "training"])).max(4),
  action: z.enum(ROTATION_ACTIONS),
  waitHours: z.number().int().min(1).max(ROTATION_WAIT_MAX),
  roleIds: Ids,
  areaIds: Ids,
  exceptRoleIds: Ids,
  exceptLeadRoles: z.boolean(),
  exceptLeadSlots: z.boolean(),
  exceptZeus: z.boolean(),
  exceptFixed: z.boolean(),
  countZeusAssigned: z.boolean()
});
const Body = z.object({ enabled: z.boolean(), rules: z.array(Rule).max(ROTATION_RULES_MAX) });
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "mission.manage");
  const body = await readValidatedBody(event, Body.parse);
  return { settings: await runService(() => saveRotationSettings(useDb(), actorOf(auth), body)) };
});

export { index_post as default };
//# sourceMappingURL=index15.post.mjs.map
