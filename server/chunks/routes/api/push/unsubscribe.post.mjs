import { d as defineEventHandler, r as requireMember, a as readValidatedBody, pC as removeSubscription, u as useDb, pD as unsubscribe } from '../../../nitro/nitro.mjs';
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

const Body = z.union([z.object({ endpoint: z.string().max(2e3) }), z.object({ id: z.number().int().positive() })]);
const unsubscribe_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => "id" in body ? removeSubscription(useDb(), auth.memberId, body.id) : unsubscribe(useDb(), auth.memberId, body.endpoint));
});

export { unsubscribe_post as default };
//# sourceMappingURL=unsubscribe.post.mjs.map
