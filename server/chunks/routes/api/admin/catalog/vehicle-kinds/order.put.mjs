import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, bX as orderVehicleKinds, u as useDb } from '../../../../../nitro/nitro.mjs';
import { a as actorOf, r as runService } from '../../../../../_/service.mjs';
import { z } from 'zod';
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

const order_put = defineEventHandler(async (event) => {
  const actor = actorOf(await requirePermission(event, "catalog.edit"));
  const body = await readValidatedBody(event, z.object({ keys: z.array(z.string().max(16)).max(100) }).parse);
  await runService(() => orderVehicleKinds(useDb(), actor, body.keys));
  return { ok: true };
});

export { order_put as default };
//# sourceMappingURL=order.put.mjs.map
