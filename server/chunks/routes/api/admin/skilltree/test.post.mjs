import { d as defineEventHandler, Y as requirePermission, G as createError, a as readValidatedBody, gq as testSkilltree, u as useDb, v as useSkilltreeEnv } from '../../../../nitro/nitro.mjs';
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

const Body = z.object({ username: z.string().max(128).optional() });
const test_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "training.milestones");
  if (!auth.card.isSuperuser) throw createError({ statusCode: 403, statusMessage: "Nur f\xFCr Superuser" });
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => testSkilltree(useDb(), useSkilltreeEnv(), auth.memberId, body.username));
});

export { test_post as default };
//# sourceMappingURL=test.post.mjs.map
