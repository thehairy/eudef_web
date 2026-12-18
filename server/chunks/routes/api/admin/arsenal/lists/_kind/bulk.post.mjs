import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, H as getRouterParam, u as useDb, ad as useArmaEnv } from '../../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../../../_/service.mjs';
import { z } from 'zod';
import { l as listKindOf, a as listCtx, b as bulkListRows, L as LIST_BULK_MAX } from '../../../../../../_/arsenal-lists.mjs';
import 'unhead/server';
import '../../../../../../_/vue.mjs';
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
import '../../../../../../_/arsenal-admin.mjs';
import '../../../../../../_/arsenal-migrate.mjs';
import '../../../../../../_/weapon-classes.mjs';

const Name = z.string().trim().min(1).max(64);
const Op = z.discriminatedUnion("action", [
  z.object({ action: z.literal("delete") }),
  z.object({ action: z.literal("stage"), stufe: z.number().int().min(0).max(7) }),
  z.object({ action: z.literal("move"), group: Name }),
  z.object({ action: z.literal("copy"), group: Name }),
  z.object({ action: z.literal("loadout-add"), loadout: Name }),
  z.object({ action: z.literal("loadout-remove"), loadout: Name })
]);
const Body = z.object({ ids: z.array(z.number().int().positive()).min(1).max(LIST_BULK_MAX), op: Op });
const bulk_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "arsenal.edit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => {
    const kind = listKindOf(getRouterParam(event, "kind"));
    const ctx = await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser });
    return bulkListRows(useDb(), ctx, actorOf(auth), kind, body.ids, body.op);
  });
});

export { bulk_post as default };
//# sourceMappingURL=bulk.post.mjs.map
