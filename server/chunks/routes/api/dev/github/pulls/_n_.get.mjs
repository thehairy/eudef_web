import { d as defineEventHandler, H as getRouterParam, G as createError, bj as getQuery, bk as githubConfig, hn as deployConfigFor, u as useDb, bz as runGithub, hm as writeConfig } from '../../../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../../../_/service.mjs';
import { a as loadPullDetail, b as brokenPulls, p as pullNumbers, c as loadPullReviews, m as mergeToken, d as planOf } from '../../../../../_/github-pull-reviews.mjs';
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

const _n__get = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const n = Number(getRouterParam(event, "n"));
  if (!Number.isInteger(n) || n < 1) throw createError({ statusCode: 400, message: "Ung\xFCltige PR-Nummer." });
  const q = getQuery(event);
  const cfg = githubConfig(event);
  const d = await deployConfigFor(event, auth.memberId);
  const db = useDb();
  return runGithub(async () => {
    const detail = await loadPullDetail(cfg, n, q.refresh === "1");
    const write = writeConfig(cfg, d);
    const [broken, reviews] = await Promise.all([brokenPulls(db, pullNumbers(detail)), loadPullReviews(db, n)]);
    return { ...detail, branch: cfg.branch, plan: planOf(detail, cfg, Boolean(write.token), broken), token: mergeToken(cfg, d), reviews };
  });
});

export { _n__get as default };
//# sourceMappingURL=_n_.get.mjs.map
