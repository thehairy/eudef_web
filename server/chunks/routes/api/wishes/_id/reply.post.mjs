import { d as defineEventHandler, r as requireMember, a as readValidatedBody, pZ as ReplyInput, p_ as replyToWish, u as useDb } from '../../../../nitro/nitro.mjs';
import { i as idParam, r as runService, a as actorOf } from '../../../../_/service.mjs';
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

const reply_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const id = idParam(event);
  const body = await readValidatedBody(event, ReplyInput.parse);
  return runService(() => replyToWish(useDb(), actorOf(auth), id, body));
});

export { reply_post as default };
//# sourceMappingURL=reply.post.mjs.map
