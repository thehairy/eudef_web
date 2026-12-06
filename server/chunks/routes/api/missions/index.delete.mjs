import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../_/auth.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { d as discardMission } from '../../../_/mission-create.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../_/mission-actions.mjs';
import '../../../_/aar.mjs';
import '../../../_/rank-times.mjs';
import '../../../_/records.mjs';
import '../../../_/unlock.mjs';
import '../../../_/briefing.mjs';
import '../../../_/mission-admin.mjs';
import '../../../_/briefing-attachments.mjs';

const index_delete = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  await runService(() => discardMission(useDb(), viewerOf(auth), idParam(event)));
  return { ok: true };
});

export { index_delete as default };
//# sourceMappingURL=index.delete.mjs.map
