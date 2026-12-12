import { d as defineEventHandler, Y as requirePermission, u as useDb, dF as skilltreeReady, v as useSkilltreeEnv, dG as milestoneList } from '../../../nitro/nitro.mjs';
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
  await requirePermission(event, "slots.templates");
  const db = useDb();
  return { milestones: await milestoneList(db), skilltree: await skilltreeReady(db, useSkilltreeEnv()) };
});

export { index_get as default };
//# sourceMappingURL=index16.get.mjs.map
