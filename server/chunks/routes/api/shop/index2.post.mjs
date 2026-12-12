import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, pP as giveCredits, pQ as giveItem, pR as GIFT_LIMITS } from '../../../nitro/nitro.mjs';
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

const Body = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("credits"), toId: z.number().int().positive(), amount: z.number().int().min(1).max(GIFT_LIMITS.amount), message: z.string().max(GIFT_LIMITS.message).optional() }),
  z.object({ kind: z.literal("item"), toId: z.number().int().positive(), productId: z.number().int().positive(), message: z.string().max(GIFT_LIMITS.message).optional() })
]);
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  return runService(() => body.kind === "credits" ? giveCredits(db, auth.memberId, body) : giveItem(db, auth.memberId, body));
});

export { index_post as default };
//# sourceMappingURL=index2.post.mjs.map
