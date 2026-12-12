import { d as defineEventHandler, a as readValidatedBody, cL as DiscordSettingsInput, cJ as settingsView, bn as useSecretKey, cK as useEnvDiscordConfig, cM as saveDiscordSettings, u as useDb } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../_/service.mjs';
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

const index_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, DiscordSettingsInput.parse);
  const next = await runService(() => saveDiscordSettings(useDb(), actorOf(auth), body, useSecretKey()));
  return { settings: settingsView(next, useEnvDiscordConfig(), useSecretKey()) };
});

export { index_post as default };
//# sourceMappingURL=index6.post.mjs.map
