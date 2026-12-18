import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, ad as useArmaEnv } from '../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../../_/service.mjs';
import { z } from 'zod';
import { j as setTypeLoadout, a as listCtx } from '../../../../../_/arsenal-lists.mjs';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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
import '../../../../../_/arsenal-admin.mjs';
import '../../../../../_/arsenal-migrate.mjs';
import '../../../../../_/weapon-classes.mjs';

const Body = z.object({ typ: z.string().max(64), loadout: z.string().trim().min(1).max(64), on: z.boolean() });
const type_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "arsenal.edit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => setTypeLoadout(useDb(), await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser }), actorOf(auth), body.typ, body.loadout, body.on));
});

export { type_post as default };
//# sourceMappingURL=type.post.mjs.map
