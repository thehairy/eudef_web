import { d as defineEventHandler, c as createError } from '../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../_/auth.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { i as idParam } from '../../../../_/service.mjs';
import { K as loadMissionState, B as loadSlotList } from '../../../../_/aar.mjs';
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
import '../../../../_/member-admin.mjs';
import '../../../../_/people.mjs';
import '../../../../_/rank-times.mjs';
import '../../../../_/records.mjs';
import '../../../../_/unlock.mjs';

const slots_get = defineEventHandler(async (event) => {
  await requireMember(event);
  const st = await loadMissionState(useDb(), idParam(event));
  if (!st) throw createError({ statusCode: 404, statusMessage: "Mission nicht gefunden" });
  return { groups: await loadSlotList(useDb(), { missionId: st.m.id }), limitsOverridden: st.m.limitsOverridden, assignment: st.assignment };
});

export { slots_get as default };
//# sourceMappingURL=slots.get.mjs.map
