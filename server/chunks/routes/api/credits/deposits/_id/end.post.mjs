import { d as defineEventHandler, r as requireMember, H as getRouterParam, G as createError, kj as endDeposit, u as useDb } from '../../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../../_/service.mjs';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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

const end_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const id = Number(getRouterParam(event, "id"));
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 400, statusMessage: "Ung\xFCltige ID" });
  return runService(() => endDeposit(useDb(), auth.memberId, id));
});

export { end_post as default };
//# sourceMappingURL=end.post.mjs.map
