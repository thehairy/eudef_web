import { d as defineEventHandler, bk as githubConfig, kh as secrets, bl as loadRepoViews, u as useDb } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../../_/service.mjs';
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

const repos_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  const base = githubConfig(event);
  return {
    repos: await loadRepoViews(useDb(), base),
    /** Portal-Token gesetzt (NUXT_GITHUB_TOKEN) */
    hasToken: Boolean(base.token),
    /** Eigene Tokens lassen sich speichern (NUXT_SECRET_KEY) */
    canStoreToken: secrets.available()
  };
});

export { repos_get as default };
//# sourceMappingURL=repos.get.mjs.map
