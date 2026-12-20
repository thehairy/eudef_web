import { d as defineEventHandler, Y as requirePermission, u as useDb, cs as useRuntimeConfig, dV as getRequestURL, dW as loadMessageConfigs, dX as sampleVars, dY as MESSAGE_GROUPS, dZ as MESSAGE_CATALOG } from '../../../../nitro/nitro.mjs';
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

const index_get = defineEventHandler(async (event) => {
  var _a;
  await requirePermission(event, "discord.manage");
  const db = useDb();
  const siteUrl = String((_a = useRuntimeConfig().public.siteUrl) != null ? _a : "") || getRequestURL(event).origin;
  const [configs, sample] = await Promise.all([loadMessageConfigs(db), sampleVars(db, siteUrl)]);
  return { configs, catalog: MESSAGE_CATALOG, groups: MESSAGE_GROUPS, sample };
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
