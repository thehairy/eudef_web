import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../_/auth.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { v as viewerOf, i as idParam, r as runService } from '../../../../_/service.mjs';
import { z } from 'zod';
import { n as autoAssign, o as setGroupOpen, z as zeusRemove, q as zeusConfirm, u as zeusAssign } from '../../../../_/mission-actions.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import '@iconify/utils';
import 'consola';
import 'drizzle-orm';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../_/member-admin.mjs';
import '../../../../_/people.mjs';
import '../../../../_/aar.mjs';
import '../../../../_/rank-times.mjs';
import '../../../../_/records.mjs';
import '../../../../_/unlock.mjs';
import '../../../../_/briefing.mjs';

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("assign"), key: z.string().max(48), memberId: z.number().int().positive(), fixed: z.boolean().optional() }),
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
