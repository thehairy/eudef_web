import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, H as getRouterParam, u as useDb, ad as useArmaEnv } from '../../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../../../_/service.mjs';
import { z } from 'zod';
import { l as listKindOf, a as listCtx, g as addListRows, L as LIST_BULK_MAX } from '../../../../../../_/arsenal-lists.mjs';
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

const Extra = z.record(z.string().max(64), z.union([z.string().max(2e3), z.number(), z.null()]));
const Row = z.object({
  name: z.string().trim().min(1).max(255),
  beschreibung: z.string().max(2e3).nullish(),
  stufe: z.number().int().min(0).max(7).optional(),
  zuordnung: z.array(z.string().max(64)).max(200).optional(),
  extra: Extra.optional()
});
const Body = z.object({ group: z.string().trim().min(1).max(64), rows: z.array(Row).min(1).max(LIST_BULK_MAX) });
const rows_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "arsenal.edit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => {
    const kind = listKindOf(getRouterParam(event, "kind"));
    const ctx = await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser });
    return addListRows(useDb(), ctx, actorOf(auth), kind, body.group, body.rows);
  });
});

export { rows_post as default };
//# sourceMappingURL=rows.post.mjs.map
