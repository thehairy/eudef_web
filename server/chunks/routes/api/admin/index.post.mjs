import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, a2 as aarQuestionAdmin, a4 as saveAarQuestion } from '../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../_/service.mjs';
import { A as AarQuestionBody } from '../../../_/aar-question-body.mjs';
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

const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "aar.questions");
  const body = await readValidatedBody(event, AarQuestionBody.parse);
  const db = useDb();
  const id = await runService(() => saveAarQuestion(db, actorOf(auth), null, body));
  return { id, ...await aarQuestionAdmin(db) };
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
