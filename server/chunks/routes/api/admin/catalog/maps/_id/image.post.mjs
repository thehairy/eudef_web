import { d as defineEventHandler, r as readValidatedBody } from '../../../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../../../_/auth.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../../_/service.mjs';
import { u as useDb } from '../../../../../../_/db.mjs';
import { z } from 'zod';
import { e as setMapImage } from '../../../../../../_/mission-admin.mjs';
import 'unhead/server';
import '../../../../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import '@iconify/utils';
import 'consola';
import 'drizzle-orm';
import '../../../../../../_/member-admin.mjs';
import '../../../../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../../../_/briefing-attachments.mjs';
import '../../../../../../_/aar.mjs';
import '../../../../../../_/rank-times.mjs';
import '../../../../../../_/records.mjs';
import '../../../../../../_/unlock.mjs';
import '../../../../../../_/mission-actions.mjs';
import '../../../../../../_/briefing.mjs';

const Body = z.object({ data: z.string().min(1).max(43e5).regex(/^[A-Za-z0-9+/=]+$/) });
const image_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "catalog.edit");
  const body = await readValidatedBody(event, Body.parse);
  await runService(() => setMapImage(useDb(), actorOf(auth), idParam(event), body.data));
  return { ok: true };
});

export { image_post as default };
//# sourceMappingURL=image.post.mjs.map
