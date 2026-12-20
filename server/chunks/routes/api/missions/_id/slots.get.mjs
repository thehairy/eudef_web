import { d as defineEventHandler, r as requireMember, u as useDb, kr as loadMissionState, G as createError, by as loadSlotList, r8 as ASSIGN_ANY, pl as canManageMission, b2 as loadMaster, am as member, b4 as loadUnlockCodes, qn as hasUnlock, pA as LIMITS_FREE_KEY, pW as limitsAdvisory } from '../../../../nitro/nitro.mjs';
import { i as idParam, v as viewerOf } from '../../../../_/service.mjs';
import { and, eq, isNull } from 'drizzle-orm';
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

const slots_get = defineEventHandler(async (event) => {
  var _a;
  const auth = await requireMember(event);
  const db = useDb();
  const st = await loadMissionState(db, idParam(event));
  if (!st) throw createError({ statusCode: 404, statusMessage: "Mission nicht gefunden" });
  const v = viewerOf(auth);
  const groups = await loadSlotList(db, { missionId: st.m.id });
  let assignable = null;
  if (!v.permissions.includes(ASSIGN_ANY) && canManageMission(st, { memberId: v.id, permissions: v.permissions })) {
    const master = await loadMaster(db);
    const members = (await db.select({ id: member.id }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn)))).map((r) => r.id);
    const codeOf = await loadUnlockCodes(db, master, members, { at: st.m.startsAt });
    const roles = [...new Set(groups.flatMap((g) => g.slots.map((x) => x.roleId)))];
    assignable = Object.fromEntries(roles.map((r) => [r, members.filter((m) => hasUnlock(codeOf(m, r)))]));
  }
  return { groups, limitsAdvisory: limitsAdvisory(st.m.type), limitsOverridden: st.m.limitsOverridden, limitsFree: st.m.limitsFree, limitsFreeApproved: !!((_a = st.approval) == null ? void 0 : _a.approvedKeys.includes(LIMITS_FREE_KEY)), assignment: st.assignment, assignable };
});

export { slots_get as default };
//# sourceMappingURL=slots.get.mjs.map
