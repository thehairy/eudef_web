import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, i8 as saveSkilltreeSettings, u as useDb, v as useSkilltreeEnv } from '../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../_/service.mjs';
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
  enabled: z.boolean(),
  url: z.string().trim().max(255),
  projects: z.array(z.object({
    projectId: z.string().trim().min(1).max(128),
    name: z.string().trim().max(128),
    areaId: z.number().int().positive().nullable(),
    /** Fehlt = unverändert; '' = löschen */
    secret: z.string().max(512).optional()
  })).max(50)
});
const settings_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "skilltree.manage");
  const body = await readValidatedBody(event, Body.parse);
  await runService(() => saveSkilltreeSettings(useDb(), { id: auth.memberId, permissions: auth.permissions }, body, useSkilltreeEnv().secretKey));
  return { ok: true };
});

export { settings_post as default };
//# sourceMappingURL=settings.post.mjs.map
