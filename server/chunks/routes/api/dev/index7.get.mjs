import { d as defineEventHandler, bk as githubConfig, u as useDb } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../_/service.mjs';
import { a as loadCalcRulesPage } from '../../../_/calc-rules-page.mjs';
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

const index_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  const repo = githubConfig(event).repo;
  return { ...await loadCalcRulesPage(useDb()), repoUrl: repo ? `https://github.com/${repo}` : null };
});

export { index_get as default };
//# sourceMappingURL=index7.get.mjs.map
