import { d as defineEventHandler, r as requireMember, B as getValidatedQuery, j as setResponseHeader, C as skilltreeDisplayToken, u as useDb, v as useSkilltreeEnv } from '../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../_/service.mjs';
import { z } from 'zod';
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

const Query = z.object({ project: z.string().trim().min(1).max(128) });
const token_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const { project } = await getValidatedQuery(event, Query.parse);
  setResponseHeader(event, "cache-control", "no-store");
  return runService(() => skilltreeDisplayToken(useDb(), useSkilltreeEnv(), auth.memberId, project));
});

export { token_get as default };
//# sourceMappingURL=token.get.mjs.map
