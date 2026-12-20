import { d as defineEventHandler, r as requireMember, a as readValidatedBody, kl as createDeposit, u as useDb, cY as DEPOSIT_LIMITS } from '../../../nitro/nitro.mjs';
import { r as runService } from '../../../_/service.mjs';
import { z } from 'zod';
import 'unhead/server';
import '../../../_/vue.mjs';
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

const Body = z.object({
  amount: z.number().int().min(1).max(DEPOSIT_LIMITS.amount),
  days: z.number().int().min(1).max(DEPOSIT_LIMITS.days),
  renew: z.boolean().default(false)
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => createDeposit(useDb(), auth.memberId, body));
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
