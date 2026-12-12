import { d as defineEventHandler, c1 as deleteCreditRule, u as useDb } from '../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf, i as idParam } from '../../../../../_/service.mjs';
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

const _id__delete = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  return runService(() => deleteCreditRule(useDb(), actorOf(auth), idParam(event)));
});

export { _id__delete as default };
//# sourceMappingURL=_id_.delete.mjs.map
