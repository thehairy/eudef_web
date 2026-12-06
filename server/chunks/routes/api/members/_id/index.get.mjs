import { d as defineEventHandler, c as createError, j as getQuery } from '../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../_/auth.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { i as idParam, v as viewerOf, r as runService } from '../../../../_/service.mjs';
import { aj as mayOpenMatrix, ak as matrixFormData, al as matrixProposal } from '../../../../_/aar.mjs';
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

const index_get = defineEventHandler(async (event) => {
  var _a;
  const auth = await requireMember(event);
  const db = useDb();
  const id = idParam(event);
  if (!await mayOpenMatrix(db, viewerOf(auth))) throw createError({ statusCode: 403, statusMessage: "Fehlende Berechtigung" });
  const q = getQuery(event);
  if (q.offense) {
    const ref = String((_a = q.ref) != null ? _a : "");
    return runService(() => matrixProposal(db, viewerOf(auth), id, Number(q.offense), {
      missionId: ref.startsWith("m:") ? Number(ref.slice(2)) : null,
      operationId: ref.startsWith("o:") ? Number(ref.slice(2)) : null
    }));
  }
  return matrixFormData(db, viewerOf(auth), id);
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
