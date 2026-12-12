import { d as defineEventHandler, r as requireMember, u as useDb, px as loadVapid, bn as useSecretKey, py as listSubscriptions } from '../../nitro/nitro.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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
  const auth = await requireMember(event);
  const db = useDb();
  const vapid = await loadVapid(db, useSecretKey());
  return { publicKey: (_a = vapid == null ? void 0 : vapid.publicKey) != null ? _a : null, devices: await listSubscriptions(db, auth.memberId) };
});

export { index_get as default };
//# sourceMappingURL=index17.get.mjs.map
