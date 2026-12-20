import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, E as useTsEnv } from '../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../_/service.mjs';
import { z } from 'zod';
import { s as sendLinkCode } from '../../../../_/link.mjs';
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

const Body = z.object({ clid: z.number().int().positive() });
const code_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const { clid } = await readValidatedBody(event, Body.parse);
  return runService(() => sendLinkCode(useDb(), useTsEnv(), auth.memberId, clid));
});

export { code_post as default };
//# sourceMappingURL=code.post.mjs.map
