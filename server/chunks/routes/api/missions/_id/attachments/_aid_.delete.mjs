import { d as defineEventHandler } from '../../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../../_/auth.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../../_/service.mjs';
import { u as useDb } from '../../../../../_/db.mjs';
import { r as removeAttachment } from '../../../../../_/briefing-attachments.mjs';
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
import '../../../../../_/member-admin.mjs';
import '../../../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../../_/aar.mjs';
import '../../../../../_/rank-times.mjs';
import '../../../../../_/records.mjs';
import '../../../../../_/unlock.mjs';

const _aid__delete = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  await runService(() => removeAttachment(useDb(), viewerOf(auth), idParam(event), idParam(event, "aid")));
  return { ok: true };
});

export { _aid__delete as default };
//# sourceMappingURL=_aid_.delete.mjs.map
