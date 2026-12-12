import { d as defineEventHandler, a as readValidatedBody, u as useDb, aa as useArmaEnv } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { u as updateArsenalSettings } from '../../../../_/arsenal-admin.mjs';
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
  syncEnabled: z.boolean().optional(),
  connection: z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/).optional(),
  prefix: z.string().max(48).optional(),
  stageNames: z.array(z.string().trim().min(1, "Jede Stufe braucht einen Namen.").max(40)).length(8).optional(),
  ranks: z.array(z.object({ id: z.number().int().positive(), number: z.number().int().min(0).max(20) })).max(200).optional()
});
const settings_patch = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => updateArsenalSettings(useDb(), useArmaEnv(), actorOf(auth), body));
});

export { settings_patch as default };
//# sourceMappingURL=settings.patch.mjs.map
