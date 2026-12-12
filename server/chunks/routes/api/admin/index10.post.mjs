import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, dM as loadMissionSettings, dN as saveMissionSettings, dO as AUTO_CLOSE_MAX_MINUTES, dP as UP_OFFSET_MAX_MINUTES } from '../../../nitro/nitro.mjs';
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

const Minutes = z.number().int().min(0).max(UP_OFFSET_MAX_MINUTES);
const Body = z.object({
  up1Before: Minutes,
  up2Before: Minutes,
  lockSlotsWhenRunning: z.boolean(),
  // Fehlt (älterer Stand der Seite) = bleibt wie gespeichert
  autoClose: z.boolean().optional(),
  autoCloseAfter: z.number().int().min(0).max(AUTO_CLOSE_MAX_MINUTES).optional()
});
const index_post = defineEventHandler(async (event) => {
  var _a, _b;
  const auth = await requirePermission(event, "mission.manage");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const cur = await loadMissionSettings(db);
  const next = { ...body, autoClose: (_a = body.autoClose) != null ? _a : cur.autoClose, autoCloseAfter: (_b = body.autoCloseAfter) != null ? _b : cur.autoCloseAfter };
  return { settings: await runService(() => saveMissionSettings(db, actorOf(auth), next)) };
});

export { index_post as default };
//# sourceMappingURL=index10.post.mjs.map
