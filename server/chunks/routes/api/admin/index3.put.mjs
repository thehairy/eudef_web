import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../_/service.mjs';
import { z } from 'zod';
import { s as saveModset } from '../../../_/modset.mjs';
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
import '../../../_/workshop.mjs';

const Id = z.string().max(32);
const Mod = z.object({ name: z.string().max(255), workshopId: Id });
const Body = z.object({
  baseVersion: z.string().max(32),
  version: z.string().max(32),
  coreName: z.string().max(128),
  additionalName: z.string().max(128),
  core: z.array(Mod.extend({ featured: z.boolean().default(false) })).max(500),
  dlcs: z.array(z.object({ name: z.string().max(255), appId: Id, compatId: Id, compatName: z.string().max(255) })).max(50),
  groups: z.array(z.object({
    name: z.string().max(128),
    exactlyOne: z.boolean(),
    options: z.array(z.object({ name: z.string().max(255), workshopId: Id, description: z.string().max(2e3), warning: z.string().max(1e3).default(""), defaultOn: z.boolean().default(false), featured: z.boolean().default(false), deps: z.array(Mod).max(30) })).max(100)
  })).max(50)
});
const index_put = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "modset.edit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => saveModset(useDb(), actorOf(auth), body));
});

export { index_put as default };
//# sourceMappingURL=index3.put.mjs.map
