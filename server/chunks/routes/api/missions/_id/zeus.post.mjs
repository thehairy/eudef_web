import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, pa as autoAssign, pb as setGroupOpen, pc as zeusRemove, pd as zeusConfirm, pe as zeusGuest, pf as zeusAssign, pg as GUEST_NAME_MAX } from '../../../../nitro/nitro.mjs';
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
  z.object({ action: z.literal("assign"), key: z.string().max(48), memberId: z.number().int().positive(), fixed: z.boolean().optional() }),
  z.object({ action: z.literal("guest"), key: z.string().max(48), name: z.string().max(GUEST_NAME_MAX * 2) }),
  z.object({ action: z.literal("confirm"), key: z.string().max(48) }),
  z.object({ action: z.literal("remove"), key: z.string().max(48) }),
  z.object({ action: z.literal("open"), groupKey: z.string().max(32), open: z.boolean() }),
  z.object({ action: z.literal("auto") })
]);
const zeus_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const v = viewerOf(auth);
  const id = idParam(event);
  return runService(async () => {
    switch (body.action) {
      case "assign":
        return zeusAssign(db, v, id, body.key, body.memberId, { fixed: body.fixed });
      case "guest":
        return zeusGuest(db, v, id, body.key, body.name);
      case "confirm":
        return zeusConfirm(db, v, id, body.key);
      case "remove":
        return zeusRemove(db, v, id, body.key);
      case "open":
        return setGroupOpen(db, v, id, body.groupKey, body.open);
      case "auto":
        return autoAssign(db, v, id);
    }
  });
});

export { zeus_post as default };
//# sourceMappingURL=zeus.post.mjs.map
