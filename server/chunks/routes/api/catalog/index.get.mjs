import { d as defineEventHandler, u as useDb, jQ as getAuth, r as requireMember, k8 as listVehicleKinds } from '../../../nitro/nitro.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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
  const db = useDb();
  const auth = await getAuth(event);
  let canEdit = false;
  if ((auth == null ? void 0 : auth.state) === "member" && auth.memberId !== null) {
    const m = await requireMember(event);
    canEdit = m.permissions.includes("catalog.edit");
  }
  return { kinds: await listVehicleKinds(db, canEdit), canEdit };
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
