import { d as defineEventHandler, r as requireMember, lj as deleteAbsence, u as useDb } from '../../../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../../_/service.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const _memberId__delete = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  await runService(() => deleteAbsence(useDb(), viewerOf(auth), idParam(event), idParam(event, "memberId")));
  return { ok: true };
});

export { _memberId__delete as default };
//# sourceMappingURL=_memberId_.delete.mjs.map
