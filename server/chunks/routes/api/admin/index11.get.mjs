import { d as defineEventHandler, u as useDb, bF as loadStoredSettings, bI as useRuntimeConfig, cJ as settingsView, bn as useSecretKey, cK as useEnvDiscordConfig } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../_/service.mjs';
import { d as discordMappings, m as mappingSources, a as discordHealth } from '../../../_/discord-admin.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const index_get = defineEventHandler(async (event) => {
  var _a;
  await requireSuperuser(event);
  const db = useDb();
  const [stored, mappings, sources, health] = await Promise.all([loadStoredSettings(db), discordMappings(db), mappingSources(db), discordHealth(db)]);
  return {
    settings: settingsView(stored, useEnvDiscordConfig(), useSecretKey()),
    mappings,
    sources,
    health,
    siteUrl: String((_a = useRuntimeConfig().public.siteUrl) != null ? _a : "")
  };
});

export { index_get as default };
//# sourceMappingURL=index11.get.mjs.map
