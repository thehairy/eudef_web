import { d as defineEventHandler, Y as requirePermission, u as useDb } from '../../../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../../_/service.mjs';
import { d as removeMapImage } from '../../../../../../_/mission-admin.mjs';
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
import '../../../../../../_/radio.mjs';

const image_delete = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "catalog.edit");
  await runService(() => removeMapImage(useDb(), actorOf(auth), idParam(event)));
  return { ok: true };
});

export { image_delete as default };
//# sourceMappingURL=image.delete.mjs.map
