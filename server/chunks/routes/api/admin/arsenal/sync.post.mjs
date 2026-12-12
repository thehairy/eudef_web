import { d as defineEventHandler, Y as requirePermission, u as useDb, aa as useArmaEnv } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
import { b as syncArsenalNow } from '../../../../_/arsenal-admin.mjs';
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

const sync_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "arsenal.edit");
  return runService(() => syncArsenalNow(useDb(), useArmaEnv(), actorOf(auth)));
});

export { sync_post as default };
//# sourceMappingURL=sync.post.mjs.map
