import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, oY as rejectMission, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { z } from 'zod';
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

const Body = z.object({ reason: z.string().max(1e3) });
const reject_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "mission.approve");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => rejectMission(useDb(), viewerOf(auth), idParam(event), body.reason));
});

export { reject_post as default };
//# sourceMappingURL=reject.post.mjs.map
