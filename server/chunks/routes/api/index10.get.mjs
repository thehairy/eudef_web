import { d as defineEventHandler, r as requireMember, u as useDb, n3 as memberList, eo as loadOrgUnits, n4 as openClaims, n5 as openLeaveRequests, n6 as candidates, md as orgUnitView } from '../../nitro/nitro.mjs';
import { i as inactiveWork } from '../../_/member-activity.mjs';
import { p as presenceOf } from '../../_/presence.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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

const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const db = useDb();
  const can = (k) => auth.permissions.includes(k);
  const [rows, units, presence] = await Promise.all([memberList(db), loadOrgUnits(db), presenceOf(db)]);
  return {
    rows: rows.map((r) => {
      var _a, _b, _c;
      const p = presence.get(r.id);
      return { ...r, presence: (_a = p == null ? void 0 : p.state) != null ? _a : "offline", lastSeenAt: (_b = p == null ? void 0 : p.lastSeenAt) != null ? _b : null, idleSince: (_c = p == null ? void 0 : p.lastActiveAt) != null ? _c : null };
    }),
    orgUnits: units.map((u) => orgUnitView(u)),
    work: {
      onboard: can("member.onboard") ? { candidates: await candidates(db) } : null,
      leave: can("person.leave") ? await openLeaveRequests(db) : null,
      claims: can("person.discord") ? await openClaims(db) : null,
      inactive: can("person.activity") ? await inactiveWork(db) : null
    }
  };
});

export { index_get as default };
//# sourceMappingURL=index10.get.mjs.map
