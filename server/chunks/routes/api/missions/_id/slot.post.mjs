import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../_/auth.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { v as viewerOf, i as idParam, r as runService } from '../../../../_/service.mjs';
import { z } from 'zod';
import { j as randomSlot, l as leaveSlot, t as takeOverSlot, k as takeSlot } from '../../../../_/mission-actions.mjs';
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
