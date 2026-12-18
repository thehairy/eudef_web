import { d as defineEventHandler, aV as requireAnyPermission, B as getValidatedQuery, u as useDb, ad as useArmaEnv } from '../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../_/service.mjs';
import { z } from 'zod';
import { y as whereIs, a as listCtx } from '../../../../_/arsenal-lists.mjs';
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
import '../../../../_/arsenal-admin.mjs';
import '../../../../_/arsenal-migrate.mjs';
import '../../../../_/weapon-classes.mjs';

const Query = z.object({ q: z.string().max(100).default("") });
const where_get = defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ["arsenal.view", "arsenal.edit"]);
  const query = await getValidatedQuery(event, Query.parse);
  return runService(async () => whereIs(await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser }), query.q));
});

export { where_get as default };
//# sourceMappingURL=where.get.mjs.map
