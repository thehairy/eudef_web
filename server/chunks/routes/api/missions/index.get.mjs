import { d as defineEventHandler, c as createError } from '../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { i as idParam } from '../../../_/service.mjs';
import { m as missionPage } from '../../../_/mission-view.mjs';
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
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import '../../../_/aar.mjs';
import '../../../_/rank-times.mjs';
import '../../../_/records.mjs';
import '../../../_/unlock.mjs';
import '../../../_/briefing-attachments.mjs';
import '../../../_/briefing.mjs';

const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const page = await missionPage(useDb(), idParam(event), { memberId: auth.memberId, permissions: auth.permissions, isSuperuser: auth.card.isSuperuser });
  if (!page) throw createError({ statusCode: 404, statusMessage: "Mission nicht gefunden" });
  return page;
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
