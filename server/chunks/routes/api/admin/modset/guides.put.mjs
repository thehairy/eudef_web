import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { s as saveGuides, G as Guide } from '../../../../_/lexicon.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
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

const Body = z.object({ guides: z.array(Guide).max(30) });
const guides_put = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "modset.edit");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => saveGuides(useDb(), actorOf(auth), body.guides));
});

export { guides_put as default };
//# sourceMappingURL=guides.put.mjs.map
