import { d as defineEventHandler, I as requireAuth, u as useDb, nI as candidateView, nJ as notifyNoSlots } from '../../../nitro/nitro.mjs';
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
  var _a, _b, _c;
  const auth = await requireAuth(event, ["guest", "claim_pending", "locked"]);
  const db = useDb();
  const view = await candidateView(db, auth.discordId);
  const noSlots = !((_a = view.request) == null ? void 0 : _a.active) && !view.slots.length;
  const prueferInformiert = noSlots ? await notifyNoSlots(db, { discordId: auth.discordId, discordName: (_c = (_b = auth.discord) == null ? void 0 : _b.name) != null ? _c : "" }) : false;
  return { ...view, prueferInformiert };
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
