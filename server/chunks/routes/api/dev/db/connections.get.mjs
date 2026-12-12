import { d as defineEventHandler, bI as useRuntimeConfig, j0 as loadConnectionsView, bn as useSecretKey, u as useDb } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, a as actorOf } from '../../../../_/service.mjs';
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

const connections_get = defineEventHandler(async (event) => {
  var _a;
  const auth = await requireSuperuser(event);
  const cfg = useRuntimeConfig();
  return loadConnectionsView(useDb(), actorOf(auth), { url: String(cfg.databaseUrl), roUrl: String((_a = cfg.databaseRoUrl) != null ? _a : "") }, useSecretKey());
});

export { connections_get as default };
//# sourceMappingURL=connections.get.mjs.map
