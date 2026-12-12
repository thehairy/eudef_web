import { d as defineEventHandler, jl as loadConnectionInfo, i_ as useReadTarget, iY as DbConnectionParam, bj as getQuery } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService } from '../../../../_/service.mjs';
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

const info_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  return runService(async () => loadConnectionInfo(await useReadTarget(DbConnectionParam.parse(getQuery(event).c))));
});

export { info_get as default };
//# sourceMappingURL=info.get.mjs.map
