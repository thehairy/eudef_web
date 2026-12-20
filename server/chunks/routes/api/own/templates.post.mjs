import { d as defineEventHandler, Y as requirePermission } from '../../../nitro/nitro.mjs';
import { r as runTemplateOp } from '../../../_/template-ops.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../../_/mission-schemas.mjs';
import '../../../_/service.mjs';
import '../../../_/mission-admin.mjs';
import '../../../_/radio.mjs';

const templates_post = defineEventHandler(async (event) => {
  var _a;
  const auth = await requirePermission(event, "slots.own");
  return (_a = await runTemplateOp(event, auth, auth.memberId)) != null ? _a : { ok: true };
});

export { templates_post as default };
//# sourceMappingURL=templates.post.mjs.map
