import { d as defineEventHandler, Y as requirePermission, bS as removeVehicleKindImage, u as useDb } from '../../../../../../nitro/nitro.mjs';
import { a as actorOf, r as runService } from '../../../../../../_/service.mjs';
import { k as kindParam } from '../../../../../../_/vehicle-kinds.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const image_delete = defineEventHandler(async (event) => {
  const actor = actorOf(await requirePermission(event, "catalog.edit"));
  await runService(() => removeVehicleKindImage(useDb(), actor, kindParam(event)));
  return { ok: true };
});

export { image_delete as default };
//# sourceMappingURL=image.delete.mjs.map
