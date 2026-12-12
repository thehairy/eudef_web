import { d as defineEventHandler, Y as requirePermission, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
import { p as publishLanding } from '../../../../_/landing.mjs';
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

const publish_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "landing.edit");
  const result = await runService(() => publishLanding(useDb(), actorOf(auth)));
  return result;
});

export { publish_post as default };
//# sourceMappingURL=publish.post.mjs.map
