import { d as defineEventHandler, Y as requirePermission, B as getValidatedQuery, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { d as deleteModsetVersion } from '../../../../_/modset.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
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
import '../../../../_/workshop.mjs';

const Query = z.object({ version: z.string().min(1).max(32) });
const versions_delete = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "modset.edit");
  const { version } = await getValidatedQuery(event, Query.parse);
  await runService(() => deleteModsetVersion(useDb(), actorOf(auth), version));
  return { ok: true };
});

export { versions_delete as default };
//# sourceMappingURL=versions.delete.mjs.map
