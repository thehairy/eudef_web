import { d as defineEventHandler, u as useDb, jC as loadDeployTickets, hd as portalWish } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../../_/service.mjs';
import { inArray } from 'drizzle-orm';
import 'unhead/server';
import '../../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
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

const tickets_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  const db = useDb();
  const list = await loadDeployTickets(db);
  const former = list.length ? await db.select({ id: portalWish.id, formerKey: portalWish.formerKey }).from(portalWish).where(inArray(portalWish.id, list.map((t) => t.id))) : [];
  const byId = new Map(former.map((r) => [r.id, r.formerKey]));
  return list.map((t) => {
    var _a;
    return { ...t, formerKey: (_a = byId.get(t.id)) != null ? _a : null };
  });
});

export { tickets_get as default };
//# sourceMappingURL=tickets.get.mjs.map
