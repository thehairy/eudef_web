import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { y as getAuth, z as revokeSession, B as clearSessionCookie } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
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
import 'drizzle-orm';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';

const logout_post = defineEventHandler(async (event) => {
  const auth = await getAuth(event);
  if (auth) await revokeSession(useDb(), auth.session.idHash);
  clearSessionCookie(event);
  return { ok: true };
});

export { logout_post as default };
//# sourceMappingURL=logout.post.mjs.map
