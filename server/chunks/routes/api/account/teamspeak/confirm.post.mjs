import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../_/service.mjs';
import { z } from 'zod';
import { c as confirmLinkCode } from '../../../../_/link.mjs';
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

const Body = z.object({ code: z.string().trim().regex(/^\d{6}$/, "Der Code hat 6 Ziffern.") });
const confirm_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const { code } = await readValidatedBody(event, Body.parse);
  return runService(() => confirmLinkCode(useDb(), auth.memberId, code));
});

export { confirm_post as default };
//# sourceMappingURL=confirm.post.mjs.map
