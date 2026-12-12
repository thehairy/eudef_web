import { d as defineEventHandler, Y as requirePermission, bj as getQuery, u as useDb, bk as githubConfig, bl as loadRepoViews, bm as loadDevChanges, bn as useSecretKey, bo as matchesPull, bp as changelogStateOfPulls, bq as PORTAL_REPO_KEY, br as changelogStateOfChanges } from '../../../../nitro/nitro.mjs';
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

const LIMIT = 60;
const changes_get = defineEventHandler(async (event) => {
  var _a, _b;
  await requirePermission(event, "changelog.edit");
  const query = getQuery(event);
  const q = String((_a = query.q) != null ? _a : "").slice(0, 200).trim();
  const repo = String((_b = query.repo) != null ? _b : "all").slice(0, 20) || "all";
  const db = useDb();
  const base = githubConfig(event);
  const [repos, set] = await Promise.all([loadRepoViews(db, base), loadDevChanges(db, base, useSecretKey(), { repo })]);
  const theme = new Map(repos.map((r) => [r.key, r.theme.toLowerCase()]));
  const hits = set.changes.filter((c) => {
    var _a2, _b2;
    return !q || matchesPull({ number: (_a2 = c.number) != null ? _a2 : 0, title: `${c.title}
${c.label}
${c.ref}
${(_b2 = theme.get(c.repo)) != null ? _b2 : ""}`, author: c.author, body: [] }, q);
  }).slice(0, LIMIT);
  const prStates = await changelogStateOfPulls(db, hits.filter((c) => c.repo === PORTAL_REPO_KEY).map((c) => c.number));
  const ids = /* @__PURE__ */ new Map();
  for (const x of set.extras) {
    const refs = hits.filter((c) => c.repo === x.view.key).map((c) => c.ref);
    for (const [ref, st] of await changelogStateOfChanges(db, x.row.id, refs)) ids.set(`${x.view.key}:${ref}`, st.id);
  }
  return {
    repos: repos.map((r) => ({ key: r.key, theme: r.theme, color: r.color })),
    errors: set.states.filter((s) => s.error).map((s) => ({ key: s.key, error: s.error })),
    changes: hits.map((c) => {
      var _a2;
      return {
        key: c.key,
        repo: c.repo,
        kind: c.kind,
        ref: c.ref,
        label: c.label,
        title: c.title,
        at: c.at,
        live: c.live,
        url: c.url,
        /** Portal-PR-Nummer bzw. ID im Eingang (null = noch nicht im Eingang, entsteht beim Verknüpfen) */
        number: c.repo === PORTAL_REPO_KEY ? c.number : null,
        change: (_a2 = ids.get(c.key)) != null ? _a2 : null,
        known: c.repo === PORTAL_REPO_KEY ? prStates.has(c.number) : ids.has(c.key)
      };
    })
  };
});

export { changes_get as default };
//# sourceMappingURL=changes.get.mjs.map
