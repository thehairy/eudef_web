import { d as defineEventHandler, Y as requirePermission, dy as useDiscordRuntime, G as createError, e7 as syncDiscordRoles, u as useDb, F as ServiceError } from '../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../_/service.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const preview_get = defineEventHandler(async (event) => {
  await requirePermission(event, "discord.manage");
  const rt = await useDiscordRuntime();
  if (!rt.config.botToken) throw createError({ statusCode: 409, statusMessage: "Kein Bot-Token eingetragen." });
  return runService(async () => {
    try {
      const res = await syncDiscordRoles(useDb(), rt, { dryRun: true });
      return { changes: res.changes, notOnServer: res.notOnServer, errors: res.errors };
    } catch (e) {
      throw new ServiceError(`Discord: ${e.message}`, 502);
    }
  });
});

export { preview_get as default };
//# sourceMappingURL=preview.get.mjs.map
