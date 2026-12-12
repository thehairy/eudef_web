import { d as defineEventHandler, a as readValidatedBody, u as useDb, gk as useJobContext } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { r as runJobNow } from '../../../../_/dev-jobs.mjs';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const Body = z.object({ name: z.string().min(1).max(64) });
const run_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => runJobNow(useDb(), actorOf(auth), await useJobContext(), body.name));
});

export { run_post as default };
//# sourceMappingURL=run.post.mjs.map
