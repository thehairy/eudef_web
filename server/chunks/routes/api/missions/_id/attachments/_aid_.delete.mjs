import { d as defineEventHandler, r as requireMember, nr as removeAttachment, u as useDb } from '../../../../../nitro/nitro.mjs';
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

const _aid__delete = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  await runService(() => removeAttachment(useDb(), viewerOf(auth), idParam(event), idParam(event, "aid")));
  return { ok: true };
});

export { _aid__delete as default };
//# sourceMappingURL=_aid_.delete.mjs.map
