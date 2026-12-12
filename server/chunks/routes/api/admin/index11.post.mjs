import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, ee as saveWelcome, ef as withdraw, eg as previewAudience, eh as sendMessage, ei as SendInput, ej as Audience, ek as WelcomeTemplate } from '../../../nitro/nitro.mjs';
import { a as actorOf, r as runService } from '../../../_/service.mjs';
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

const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("send"), message: SendInput }),
  z.object({ op: z.literal("preview"), kind: z.enum(["announcement", "system"]), audience: Audience.nullable() }),
  z.object({ op: z.literal("withdraw"), id: z.number().int().positive() }),
  z.object({ op: z.literal("welcome"), template: WelcomeTemplate })
]);
const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "notify.send");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const actor = actorOf(auth);
  return runService(async () => {
    switch (body.op) {
      case "send":
        return sendMessage(db, actor, body.message);
      case "preview":
        return previewAudience(db, body.kind, body.audience);
      case "withdraw":
        return withdraw(db, actor, body.id);
      case "welcome":
        return saveWelcome(db, actor, body.template);
    }
  });
});

export { index_post as default };
//# sourceMappingURL=index11.post.mjs.map
