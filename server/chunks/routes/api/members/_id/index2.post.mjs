import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { e as addNote } from '../../../../_/member-admin.mjs';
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
import 'node:url';
import '@iconify/utils';
import 'consola';
import 'drizzle-orm';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../_/people.mjs';

const Body = z.object({ text: z.string().trim().min(1, "Die Notiz ist leer.").max(5e3) });
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.notes");
  const { text } = await readValidatedBody(event, Body.parse);
  await runService(() => addNote(useDb(), actorOf(auth), idParam(event), text));
  return { ok: true };
});

export { index_post as default };
//# sourceMappingURL=index2.post.mjs.map
