import { d as defineEventHandler } from '../../../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../../../_/auth.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../../../_/service.mjs';
import { u as useDb } from '../../../../../../_/db.mjs';
import { d as removeMapImage } from '../../../../../../_/mission-admin.mjs';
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

const image_delete = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "catalog.edit");
  await runService(() => removeMapImage(useDb(), actorOf(auth), idParam(event)));
  return { ok: true };
});

export { image_delete as default };
//# sourceMappingURL=image.delete.mjs.map
