import { d as defineEventHandler, a as readValidatedBody, u as useDb, iY as DbConnectionParam, bj as getQuery } from '../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../../_/service.mjs';
import { r as runWrite, d as DbWriteInput } from '../../../../../_/db-write.mjs';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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

const run_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, (b) => DbWriteInput.parse(b));
  return runService(() => runWrite(useDb(), actorOf(auth), body, /* @__PURE__ */ new Date(), DbConnectionParam.parse(getQuery(event).c)));
});

export { run_post as default };
//# sourceMappingURL=run.post.mjs.map
