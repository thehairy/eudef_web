import { d as defineEventHandler, u as useDb, bk as githubConfig, jK as loadDeploySummary, jL as deployConfig, bl as loadRepoViews, bm as loadDevChanges, bn as useSecretKey, hg as changelogPr, kw as githubChange, kx as loadDbSummary, ky as loadFlagsSummary, kz as viewAsCount, kA as loadPresenceSummary, bI as useRuntimeConfig, jM as rememberDeployNo, jN as buildInfo, kB as loadErrorSummary, kC as loadFreshErrors } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../_/service.mjs';
import { l as loadCalcRulesSummary } from '../../../_/calc-rules-page.mjs';
import { a as loadJobsSummary } from '../../../_/dev-jobs.mjs';
import { count, eq } from 'drizzle-orm';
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

const overview_get = defineEventHandler(async (event) => {
  var _a, _b, _c, _d;
  await requireSuperuser(event);
  const db = useDb();
  const base = githubConfig(event);
  const [deploy, repos, set, [prOpen], [chOpen], jobs, dbUsage, flags, views, rules, presence] = await Promise.all([
    loadDeploySummary(db, base, deployConfig(event)).catch((e) => ({ error: e.message })),
    loadRepoViews(db, base),
    loadDevChanges(db, base, useSecretKey()),
    db.select({ n: count() }).from(changelogPr).where(eq(changelogPr.status, "open")),
    db.select({ n: count() }).from(githubChange).where(eq(githubChange.status, "open")),
    loadJobsSummary(db),
    loadDbSummary(db).catch((e) => ({ error: e.message })),
    loadFlagsSummary(db),
    viewAsCount(db),
    loadCalcRulesSummary(db).catch((e) => ({ error: e.message })),
    loadPresenceSummary(db, String((_a = useRuntimeConfig().app.buildId) != null ? _a : ""))
  ]);
  if (!("error" in deploy)) await rememberDeployNo(db, buildInfo().commit, deploy.liveNumber).catch(() => {
  });
  const errors = await Promise.all([loadErrorSummary(db), loadFreshErrors(db)]).then(([sum, fresh]) => ({ ...sum, freshGroups: fresh }), (e) => ({ error: e.message }));
  const theme = new Map(repos.map((r) => [r.key, r.theme]));
  return {
    deploy,
    errors,
    db: dbUsage,
    github: {
      repos: repos.length,
      notInChangelog: ((_b = prOpen == null ? void 0 : prOpen.n) != null ? _b : 0) + ((_c = chOpen == null ? void 0 : chOpen.n) != null ? _c : 0),
      pending: set.states.filter((x) => x.pendingCount).map((x) => {
        var _a2;
        return { key: x.key, theme: (_a2 = theme.get(x.key)) != null ? _a2 : x.key, count: x.pendingCount };
      }),
      errors: set.states.filter((x) => x.error).map((x) => {
        var _a2;
        return { key: x.key, theme: (_a2 = theme.get(x.key)) != null ? _a2 : x.key, error: x.error };
      }),
      fetchedAt: (_d = set.states.map((x) => x.fetchedAt).filter((x) => !!x).sort()[0]) != null ? _d : null
    },
    jobs,
    flags,
    /* 08 Als Mitglied ansehen: Ansichten der letzten sieben Tage */
    viewAs: { week: views },
    /* 10 Rechenregeln: Schatten, umgeschaltet, ausbaubar */
    rules,
    /* 11 Im Portal: online, abwesend, auf altem Stand */
    presence
  };
});

export { overview_get as default };
//# sourceMappingURL=overview.get.mjs.map
