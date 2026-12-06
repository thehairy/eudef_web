import { d as defineEventHandler } from '../../nitro/nitro.mjs';
import { r as requireMember } from '../../_/auth.mjs';
import { u as useDb } from '../../_/db.mjs';
import { A as memberList, a as loadOrgUnits, B as openClaims, D as openLeaveRequests, F as candidates, w as orgUnitView } from '../../_/people.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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

const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const db = useDb();
  const can = (k) => auth.permissions.includes(k);
  const [rows, units] = await Promise.all([memberList(db), loadOrgUnits(db)]);
  return {
    rows,
    orgUnits: units.map((u) => orgUnitView(u)),
    work: {
      onboard: can("member.onboard") ? { candidates: await candidates(db) } : null,
      leave: can("person.leave") ? await openLeaveRequests(db) : null,
      claims: can("person.discord") ? await openClaims(db) : null
    }
  };
});

export { index_get as default };
//# sourceMappingURL=index5.get.mjs.map
