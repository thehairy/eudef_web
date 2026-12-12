import { d as defineEventHandler, bj as getQuery, jS as PULL_TEST_FILTERS, bk as githubConfig, u as useDb, jT as dropCommitCache, bm as loadDevChanges, bn as useSecretKey, bq as PORTAL_REPO_KEY, jU as loadPullInfos, bp as changelogStateOfPulls, br as changelogStateOfChanges, jV as portalRepoView, jW as PER_PAGE, jX as fillPullInfos, jY as pullTestState, bo as matchesPull, jZ as pullTestBucket } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../../_/service.mjs';
import { l as latestPullReviews } from '../../../../_/github-pull-reviews.mjs';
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

const FILTERS = ["all", "pending", "migration", "nochangelog"];
const changes_get = defineEventHandler(async (event) => {
  var _a, _b, _c, _d, _e, _f, _g;
  await requireSuperuser(event);
  const query = getQuery(event);
  const page = Math.min(Math.max(Number(query.page) || 1, 1), 100);
  const q = String((_a = query.q) != null ? _a : "").slice(0, 200);
  const repo = String((_b = query.repo) != null ? _b : "all").slice(0, 20) || "all";
  const force = query.refresh === "1" || query.refresh === "true";
  const filter = FILTERS.includes(query.filter) ? query.filter : "all";
  const test = PULL_TEST_FILTERS.includes(query.test) ? query.test : "all";
  const base = githubConfig(event);
  const db = useDb();
  if (force) dropCommitCache(base);
  const set = await loadDevChanges(db, base, useSecretKey(), { repo, force });
  const portalNumbers = set.changes.filter((c) => c.repo === PORTAL_REPO_KEY).map((c) => c.number);
  const openPortal = set.open.filter((o) => o.repo === PORTAL_REPO_KEY);
  const [infos, prStates, reviews] = await Promise.all([
    loadPullInfos(db, portalNumbers),
    changelogStateOfPulls(db, portalNumbers),
    latestPullReviews(db, [...portalNumbers, ...openPortal.map((o) => o.number)])
  ]);
  const testOf = (repoKey, n, head) => {
    const r = repoKey === PORTAL_REPO_KEY && n ? reviews.get(n) : void 0;
    const st = r ? pullTestState(r, head) : null;
    return r && st ? { ...st, by: r.by, at: r.at, comment: r.comment } : null;
  };
  const states = /* @__PURE__ */ new Map();
  for (const [n, st] of prStates) states.set(`${PORTAL_REPO_KEY}:${n}`, { status: st.status, entryId: st.entryId, edition: st.edition, published: st.entryStatus === "published" });
  for (const x of set.extras) {
    const refs = set.changes.filter((c) => c.repo === x.view.key).map((c) => c.ref);
    for (const [ref, st] of await changelogStateOfChanges(db, x.row.id, refs)) {
      states.set(`${x.view.key}:${ref}`, { id: st.id, status: st.status, entryId: st.entryId, edition: st.edition, published: st.entryStatus === "published" });
    }
  }
  const inChangelog = (c) => {
    var _a2;
    const st = (_a2 = states.get(c.key)) == null ? void 0 : _a2.status;
    return st === "taken" || st === "internal";
  };
  const infoOf = (c) => {
    var _a2;
    return c.repo === PORTAL_REPO_KEY ? (_a2 = infos.get(c.number)) != null ? _a2 : null : null;
  };
  const keep = (c) => {
    var _a2, _b2;
    if (filter === "pending") return c.live === false;
    if (filter === "migration") return ((_b2 = (_a2 = infoOf(c)) == null ? void 0 : _a2.migrations.length) != null ? _b2 : 0) > 0;
    if (filter === "nochangelog") return !inChangelog(c);
    return true;
  };
  const theme = /* @__PURE__ */ new Map();
  for (const v of [await portalRepoView(db, base), ...set.extras.map((x) => x.view)]) theme.set(v.key, v.theme.toLowerCase());
  const match = (c) => {
    var _a2, _b2;
    return !q || matchesPull({ number: (_a2 = c.number) != null ? _a2 : 0, title: `${c.title}
${c.label}
${(_b2 = theme.get(c.repo)) != null ? _b2 : ""}`, author: c.author, body: c.body }, q);
  };
  const bucketOf = (repoKey, kind, n, head) => repoKey === PORTAL_REPO_KEY && kind === "pull" && n ? pullTestBucket(testOf(repoKey, n, head)) : null;
  const keepTest = (b) => test === "all" || b === test;
  const listed = set.changes.filter((c) => match(c) && keep(c));
  const openBase = set.open.filter((o) => !q || match({ ...o, ref: String(o.number), label: `#${o.number}` }));
  const buckets = [
    ...listed.map((c) => bucketOf(c.repo, c.kind, c.number, null)),
    ...openBase.map((o) => bucketOf(o.repo, "pull", o.number, o.headSha))
  ];
  const testCounts = { all: buckets.length, untested: 0, tested: 0, broken: 0 };
  for (const b of buckets) if (b) testCounts[b] += 1;
  const hits = listed.filter((c) => keepTest(bucketOf(c.repo, c.kind, c.number, null)));
  const start = (page - 1) * PER_PAGE;
  const slice = hits.slice(start, start + PER_PAGE);
  const visiblePrs = slice.filter((c) => c.repo === PORTAL_REPO_KEY).map((c) => c.number);
  if (base.token && visiblePrs.length) {
    try {
      if (await fillPullInfos(db, base, visiblePrs, 5)) {
        for (const [n, i] of await loadPullInfos(db, visiblePrs)) infos.set(n, i);
      }
    } catch {
    }
  }
  const weekAgo = Date.now() - 7 * 864e5;
  const inboxOn = new Map(set.extras.map((x) => [x.view.key, x.row.inbox]));
  return {
    changes: slice.map((c) => {
      var _a2;
      const st = states.get(c.key);
      return {
        ...c,
        info: infoOf(c),
        test: testOf(c.repo, c.number, null),
        changelog: st ? { status: st.status, entryId: st.entryId, edition: st.edition, published: st.published } : null,
        /** Repo ohne Eingang: Übernehmen geht trotzdem (legt die Änderung an) */
        inbox: c.repo === PORTAL_REPO_KEY ? true : (_a2 = inboxOn.get(c.repo)) != null ? _a2 : false
      };
    }),
    open: page === 1 ? openBase.filter((o) => keepTest(bucketOf(o.repo, "pull", o.number, o.headSha))).map((o) => ({ ...o, test: testOf(o.repo, o.number, o.headSha) })) : [],
    total: hits.length,
    testCounts,
    hasMore: start + PER_PAGE < hits.length,
    states: set.states.map((s) => ({ ...s, week: set.changes.filter((c) => c.repo === s.key && new Date(c.at).getTime() >= weekAgo).length })),
    pendingCount: set.states.every((s) => s.pendingCount === null) ? null : set.states.reduce((n, s) => {
      var _a2;
      return n + ((_a2 = s.pendingCount) != null ? _a2 : 0);
    }, 0),
    notInChangelog: set.changes.filter((c) => {
      var _a2;
      return ((_a2 = states.get(c.key)) == null ? void 0 : _a2.status) === "open";
    }).length,
    weekCount: set.changes.filter((c) => new Date(c.at).getTime() >= weekAgo).length,
    liveSince: (_d = (_c = set.portal) == null ? void 0 : _c.liveSince) != null ? _d : null,
    deployUrl: (_f = (_e = set.portal) == null ? void 0 : _e.deployUrl) != null ? _f : null,
    fetchedAt: (_g = set.states.map((s) => s.fetchedAt).filter((x) => !!x).sort()[0]) != null ? _g : null,
    stale: set.states.some((s) => s.stale),
    hasToken: Boolean(base.token)
  };
});

export { changes_get as default };
//# sourceMappingURL=changes.get.mjs.map
