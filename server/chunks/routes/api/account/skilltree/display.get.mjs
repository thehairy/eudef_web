import { d as defineEventHandler, r as requireMember, t as skilltreeDisplay, v as useSkilltreeEnv, u as useDb } from '../../../../nitro/nitro.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const display_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  return skilltreeDisplay(useDb(), useSkilltreeEnv(), auth.memberId);
});

export { display_get as default };
//# sourceMappingURL=display.get.mjs.map
