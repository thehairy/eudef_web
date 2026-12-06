import { d as defineEventHandler } from '../../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../../_/auth.mjs';
import { r as runService, i as idParam } from '../../../../../_/service.mjs';
import { u as useDb } from '../../../../../_/db.mjs';
import { c as deleteNote } from '../../../../../_/member-admin.mjs';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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
import '../../../../../_/people.mjs';

const _noteId__delete = defineEventHandler(async (event) => {
  await requirePermission(event, "person.notes");
  await runService(() => deleteNote(useDb(), idParam(event), idParam(event, "noteId")));
  return { ok: true };
});

export { _noteId__delete as default };
//# sourceMappingURL=_noteId_.delete.mjs.map
