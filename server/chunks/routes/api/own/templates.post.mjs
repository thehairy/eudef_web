import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../_/auth.mjs';
import { r as runTemplateOp } from '../../../_/template-ops.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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
import '../../../_/db.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm';
import 'drizzle-orm/mysql-core';
import '../../../_/mission-schemas.mjs';
import 'zod';
import '../../../_/service.mjs';
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import '../../../_/mission-admin.mjs';
import '../../../_/briefing-attachments.mjs';
import '../../../_/aar.mjs';
import '../../../_/rank-times.mjs';
import '../../../_/records.mjs';
import '../../../_/unlock.mjs';
import '../../../_/mission-actions.mjs';
import '../../../_/briefing.mjs';

const templates_post = defineEventHandler(async (event) => {
  var _a;
  const auth = await requirePermission(event, "slots.own");
  return (_a = await runTemplateOp(event, auth, auth.memberId)) != null ? _a : { ok: true };
});

export { templates_post as default };
//# sourceMappingURL=templates.post.mjs.map
