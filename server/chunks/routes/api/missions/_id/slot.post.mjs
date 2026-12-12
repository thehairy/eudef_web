import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, p2 as randomSlot, p3 as leaveSlot, p4 as takeOverSlot, p5 as takeSlot } from '../../../../nitro/nitro.mjs';
import { v as viewerOf, i as idParam, r as runService } from '../../../../_/service.mjs';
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

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("take"), key: z.string().max(48), dlcConfirmed: z.boolean().optional() }),
  z.object({ action: z.literal("takeover"), key: z.string().max(48), dlcConfirmed: z.boolean().optional() }),
  z.object({ action: z.literal("leave") }),
  z.object({ action: z.literal("random"), dlcConfirmed: z.boolean().optional() })
]);
const slot_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const v = viewerOf(auth);
  const id = idParam(event);
  return runService(async () => {
    switch (body.action) {
      case "take":
        return takeSlot(db, v, id, body.key, body);
      case "takeover":
        return takeOverSlot(db, v, id, body.key, body);
      case "leave":
        return leaveSlot(db, v, id);
      case "random":
        return randomSlot(db, v, id, body);
    }
  });
});

export { slot_post as default };
//# sourceMappingURL=slot.post.mjs.map
