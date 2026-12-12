import { d as defineEventHandler, a as readValidatedBody, k$ as nudgeReload, bI as useRuntimeConfig, u as useDb } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../../_/service.mjs';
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

const body = z.object({ memberIds: z.array(z.number().int().positive()).max(500).optional() });
const nudge_post = defineEventHandler(async (event) => {
  var _a;
  const auth = await requireSuperuser(event);
  const { memberIds } = await readValidatedBody(event, body.parse);
  const tabs = await nudgeReload(useDb(), auth.memberId, String((_a = useRuntimeConfig().app.buildId) != null ? _a : ""), memberIds != null ? memberIds : null);
  return { tabs };
});

export { nudge_post as default };
//# sourceMappingURL=nudge.post.mjs.map
