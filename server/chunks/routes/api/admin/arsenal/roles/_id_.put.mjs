import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, b0 as ARSENAL_ROLE_NOTE_MAX, bf as ARSENAL_ROLE_LIST_MAX } from '../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../_/service.mjs';
import { z } from 'zod';
import { k as saveArsenalRole } from '../../../../../_/arsenal-lists.mjs';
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

const Name = z.string().trim().min(1).max(64);
const Body = z.object({
  weapons: z.array(Name).max(ARSENAL_ROLE_LIST_MAX),
  items: z.array(Name).max(ARSENAL_ROLE_LIST_MAX),
  same: z.number().int().positive().nullable(),
  note: z.string().max(ARSENAL_ROLE_NOTE_MAX).default("")
});
const _id__put = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "arsenal.edit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => saveArsenalRole(useDb(), actorOf(auth), idParam(event), body));
});

export { _id__put as default };
//# sourceMappingURL=_id_.put.mjs.map
