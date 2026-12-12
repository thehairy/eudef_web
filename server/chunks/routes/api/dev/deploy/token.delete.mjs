import { d as defineEventHandler, jD as deleteOwnDeployToken, u as useDb } from '../../../../nitro/nitro.mjs';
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

const token_delete = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  await deleteOwnDeployToken(useDb(), actorOf(auth));
  return { ok: true };
});

export { token_delete as default };
//# sourceMappingURL=token.delete.mjs.map
