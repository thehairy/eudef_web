import { d as defineEventHandler, r as requireMember, pl as acknowledge, u as useDb } from '../../../../nitro/nitro.mjs';
import { i as idParam, r as runService } from '../../../../_/service.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const ack_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const id = idParam(event);
  return runService(() => acknowledge(useDb(), auth.memberId, id));
});

export { ack_post as default };
//# sourceMappingURL=ack.post.mjs.map
