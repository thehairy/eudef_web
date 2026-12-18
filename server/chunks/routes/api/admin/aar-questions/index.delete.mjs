import { d as defineEventHandler, Y as requirePermission, u as useDb, a2 as aarQuestionAdmin, a3 as deleteAarQuestion } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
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

const index_delete = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "aar.questions");
  const db = useDb();
  await runService(() => deleteAarQuestion(db, actorOf(auth), idParam(event)));
  return aarQuestionAdmin(db);
});

export { index_delete as default };
//# sourceMappingURL=index.delete.mjs.map
