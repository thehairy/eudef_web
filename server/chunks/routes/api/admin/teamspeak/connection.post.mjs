import { d as defineEventHandler, Y as requirePermission, G as createError, a as readValidatedBody, gV as saveTsConnection, u as useDb, E as useTsEnv } from '../../../../nitro/nitro.mjs';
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

const port = z.number().int().min(1).max(65535);
const Body = z.object({
  enabled: z.boolean(),
  host: z.string().trim().max(255),
  queryPort: port,
  serverPort: port,
  queryUser: z.string().trim().max(128),
  /** Fehlt = unverändert; '' = gespeichertes Passwort löschen */
  password: z.string().max(256).optional(),
  nickname: z.string().trim().max(30)
});
const connection_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "teamspeak.manage");
  if (!auth.card.isSuperuser) throw createError({ statusCode: 403, statusMessage: "Nur f\xFCr Superuser" });
  const body = await readValidatedBody(event, Body.parse);
  await runService(() => saveTsConnection(useDb(), { id: auth.memberId, isSuperuser: true }, body, useTsEnv().secretKey));
  return { ok: true };
});

export { connection_post as default };
//# sourceMappingURL=connection.post.mjs.map
