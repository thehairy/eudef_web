import { d as defineEventHandler, bj as getQuery, G as createError, bq as PORTAL_REPO_KEY, bk as githubConfig, kg as loadExtraRepos, bn as useSecretKey, u as useDb, bz as runGithub, k0 as loadPullCommits } from '../../../../nitro/nitro.mjs';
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

const commits_get = defineEventHandler(async (event) => {
  var _a;
  await requireSuperuser(event);
  const query = getQuery(event);
  const number = Number(query.number);
  if (!Number.isInteger(number) || number <= 0) throw createError({ statusCode: 400, message: "PR-Nummer fehlt.", data: { message: "PR-Nummer fehlt." } });
  const repo = String((_a = query.repo) != null ? _a : PORTAL_REPO_KEY);
  const base = githubConfig(event);
  let cfg = base;
  if (repo !== PORTAL_REPO_KEY) {
    const x = (await loadExtraRepos(useDb(), base, useSecretKey())).find((r) => r.view.key === repo);
    if (!x) throw createError({ statusCode: 404, message: "Repo nicht gefunden.", data: { message: "Repo nicht gefunden." } });
    cfg = x.cfg;
  }
  return runGithub(async () => ({ commits: await loadPullCommits(cfg, number) }));
});

export { commits_get as default };
//# sourceMappingURL=commits.get.mjs.map
