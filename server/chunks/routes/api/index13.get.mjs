import { d as defineEventHandler, r as requireMember, B as getValidatedQuery, u as useDb, G as createError } from '../../nitro/nitro.mjs';
import { z } from 'zod';
import { l as loadModsetAt, m as modsetVersions } from '../../_/modset.mjs';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../_/workshop.mjs';

const Query = z.object({ version: z.string().max(32).optional() });
const index_get = defineEventHandler(async (event) => {
  var _a, _b, _c;
  const auth = await requireMember(event);
  const { version } = await getValidatedQuery(event, Query.parse);
  const db = useDb();
  const [modset, versions] = await Promise.all([loadModsetAt(db, (_a = version == null ? void 0 : version.trim()) != null ? _a : ""), modsetVersions(db)]);
  if (!modset) throw createError({ statusCode: 404, statusMessage: `Modset-Version ${version} gibt es nicht (mehr).` });
  const current = (_c = (_b = versions.find((v) => v.current)) == null ? void 0 : _b.version) != null ? _c : modset.version;
  return { ...modset, current, isCurrent: modset.version === current, versions, canEdit: auth.permissions.includes("modset.edit") };
});

export { index_get as default };
//# sourceMappingURL=index13.get.mjs.map
