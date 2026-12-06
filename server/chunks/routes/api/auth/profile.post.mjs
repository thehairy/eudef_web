import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { o as requireAuth, F as createProfile } from '../../../_/auth.mjs';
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

const profile_post = defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ["new"]);
  await createProfile(useDb(), auth.discordId);
  return { ok: true };
});

export { profile_post as default };
//# sourceMappingURL=profile.post.mjs.map
