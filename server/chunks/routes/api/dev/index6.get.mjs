import { d as defineEventHandler, X as setHeader, u as useDb, kZ as loadPresenceBoard, bI as useRuntimeConfig, bj as getQuery, k_ as logPresenceView } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../_/service.mjs';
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
  var _a;
  const auth = await requireSuperuser(event);
  setHeader(event, "cache-control", "no-store");
  const db = useDb();
  const board = await loadPresenceBoard(db, String((_a = useRuntimeConfig().app.buildId) != null ? _a : ""));
  if (board.settings.log && getQuery(event).poll !== "1") await logPresenceView(db, auth.memberId);
  return { ...board, me: auth.memberId };
});

export { index_get as default };
//# sourceMappingURL=index6.get.mjs.map
