import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, bf as ARSENAL_ROLE_LIST_MAX } from '../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../../_/service.mjs';
import { z } from 'zod';
import { m as saveArsenalRolesAll } from '../../../../../_/arsenal-lists.mjs';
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

const List = z.array(z.string().trim().min(1).max(64)).max(ARSENAL_ROLE_LIST_MAX);
const Body = z.object({ weapons: List, items: List, arsenals: List });
const all_put = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "arsenal.edit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => saveArsenalRolesAll(useDb(), actorOf(auth), body));
});

export { all_put as default };
//# sourceMappingURL=all.put.mjs.map
