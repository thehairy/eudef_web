import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, a2 as aarQuestionAdmin, aa as reorderAarQuestions, a9 as AAR_SECTION_KEYS } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const Body = z.object({ section: z.enum(AAR_SECTION_KEYS), ids: z.array(z.number().int().positive()).max(200) });
const order_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "aar.questions");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  await runService(() => reorderAarQuestions(db, actorOf(auth), body.section, body.ids));
  return aarQuestionAdmin(db);
});

export { order_post as default };
//# sourceMappingURL=order.post.mjs.map
