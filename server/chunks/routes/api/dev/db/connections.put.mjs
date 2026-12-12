import { d as defineEventHandler, a as readValidatedBody, bI as useRuntimeConfig, j1 as saveConnection, u as useDb, bn as useSecretKey, j2 as forgetReadTarget, j3 as DbConnectionsInput } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { f as forgetWritePool } from '../../../../_/db-write.mjs';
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

const connections_put = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, (b) => DbConnectionsInput.parse(b));
  const cfg = useRuntimeConfig();
  return runService(async () => {
    var _a;
    const res = await saveConnection(useDb(), actorOf(auth), { url: String(cfg.databaseUrl), roUrl: String((_a = cfg.databaseRoUrl) != null ? _a : "") }, useSecretKey(), body);
    forgetReadTarget(res.key);
    forgetWritePool(res.key);
    return res;
  });
});

export { connections_put as default };
//# sourceMappingURL=connections.put.mjs.map
