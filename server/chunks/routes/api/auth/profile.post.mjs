import { d as defineEventHandler, I as requireAuth, ic as createProfile, u as useDb } from '../../../nitro/nitro.mjs';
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

const profile_post = defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ["new"]);
  await createProfile(useDb(), auth.discordId);
  return { ok: true };
});

export { profile_post as default };
//# sourceMappingURL=profile.post.mjs.map
