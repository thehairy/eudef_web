import { z } from 'zod';
import { j_ as dropGithubCache, j$ as cached, k0 as loadPullCommits, k1 as deployTokenSource, k2 as mergePlan, F as ServiceError, hm as writeConfig, k3 as GithubError, L as auditLog, k4 as TIMEOUT_MS, k5 as ghHeaders, k6 as ghWrite, k7 as ghJson, k8 as checksState, k9 as migrationsOf, ka as parseBody, aj as member, kb as githubPullReview, kc as WISH_PRIORITIES, kd as PULL_REVIEW_VERDICTS, hd as portalWish, hi as wishKey, ke as pullBugDraft, hv as createTicket, kf as portalWishEntry } from '../nitro/nitro.mjs';
import { eq, inArray, desc, and } from 'drizzle-orm';

const ASYNC_VERSION = "2026-03-10";
const DETAIL_TTL_MS = 15e3;
const MAX_STACK = 15;
const stateOf = (p) => p.merged_at ? "merged" : p.state === "closed" ? "closed" : "open";
function latestChecks(runs) {
  var _a, _b;
  const byName = /* @__PURE__ */ new Map();
  for (const r of runs) {
    const old = byName.get(r.name);
    if (!old || ((_a = r.started_at) != null ? _a : "") > ((_b = old.started_at) != null ? _b : "")) byName.set(r.name, r);
  }
  const order = (c) => c.status !== "completed" ? 1 : checksState([c]) === "failed" ? 0 : 2;
  return [...byName.values()].map((r) => {
    var _a2, _b2, _c, _d, _e, _f;
    return {
      name: r.name,
      status: r.status,
      conclusion: r.conclusion,
      url: (_b2 = (_a2 = r.html_url) != null ? _a2 : r.details_url) != null ? _b2 : null,
      app: (_d = (_c = r.app) == null ? void 0 : _c.name) != null ? _d : null,
      startedAt: (_e = r.started_at) != null ? _e : null,
      completedAt: (_f = r.completed_at) != null ? _f : null
    };
  }).sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
}
async function fetchChecks(cfg, sha) {
  var _a;
  try {
    const r = await ghJson(cfg, `/commits/${sha}/check-runs?per_page=100`);
    return latestChecks((_a = r.check_runs) != null ? _a : []);
  } catch (e) {
    if (e instanceof GithubError && e.status === 404) return [];
    throw e;
  }
}
async function fetchStackOf(cfg, n) {
  var _a;
  try {
    const list = await ghJson(cfg, `/stacks?pull_request=${n}&per_page=100`);
    return (_a = (Array.isArray(list) ? list : []).find((st) => st.pull_requests.some((p) => p.number === n))) != null ? _a : null;
  } catch (e) {
    if (e instanceof GithubError && e.status === 404) return null;
    throw e;
  }
}
async function fetchDetail(cfg, n) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l;
  const [pull, stack, files] = await Promise.all([
    ghJson(cfg, `/pulls/${n}`),
    fetchStackOf(cfg, n),
    ghJson(cfg, `/pulls/${n}/files?per_page=100`)
  ]);
  const checks = await fetchChecks(cfg, pull.head.sha);
  let stackView = null;
  if (stack) {
    const members = stack.pull_requests.slice(0, MAX_STACK);
    const at = members.findIndex((p) => p.number === n);
    const others = await Promise.all(members.map(async (m) => {
      var _a2, _b2;
      if (m.number === n) {
        return {
          number: n,
          title: pull.title.trim(),
          url: pull.html_url,
          state: stateOf(pull),
          draft: Boolean(pull.draft),
          mergeable: (_a2 = pull.mergeable) != null ? _a2 : null,
          checks: checksState(checks),
          along: true
        };
      }
      const p = await ghJson(cfg, `/pulls/${m.number}`);
      const state = stateOf(p);
      const runs = state === "open" ? await fetchChecks(cfg, p.head.sha) : [];
      return {
        number: p.number,
        title: p.title.trim(),
        url: p.html_url,
        state,
        draft: Boolean(p.draft),
        mergeable: (_b2 = p.mergeable) != null ? _b2 : null,
        checks: state === "open" ? checksState(runs) : "none",
        along: members.indexOf(m) < at && state === "open"
      };
    }));
    stackView = { number: stack.number, base: (_b = (_a = stack.base) == null ? void 0 : _a.ref) != null ? _b : "", position: at + 1, size: stack.pull_requests.length, members: others };
  }
  return {
    number: pull.number,
    title: pull.title.trim(),
    url: pull.html_url || `https://github.com/${cfg.repo}/pull/${n}`,
    author: (_d = (_c = pull.user) == null ? void 0 : _c.login) != null ? _d : "unbekannt",
    state: stateOf(pull),
    draft: Boolean(pull.draft),
    base: pull.base.ref,
    head: { ref: pull.head.ref, sha: pull.head.sha },
    createdAt: pull.created_at,
    updatedAt: pull.updated_at,
    mergedAt: pull.merged_at,
    mergedBy: (_f = (_e = pull.merged_by) == null ? void 0 : _e.login) != null ? _f : null,
    mergeable: (_g = pull.mergeable) != null ? _g : null,
    mergeableState: (_h = pull.mergeable_state) != null ? _h : "unknown",
    additions: (_i = pull.additions) != null ? _i : 0,
    deletions: (_j = pull.deletions) != null ? _j : 0,
    changedFiles: (_k = pull.changed_files) != null ? _k : files.length,
    commitCount: (_l = pull.commits) != null ? _l : 0,
    body: parseBody(pull.body),
    migrations: migrationsOf(files),
    checks: { state: checksState(checks), list: checks },
    stack: stackView,
    files: files.map((f) => {
      var _a2, _b2;
      return { name: f.filename, status: f.status, additions: (_a2 = f.additions) != null ? _a2 : 0, deletions: (_b2 = f.deletions) != null ? _b2 : 0 };
    }),
    fetchedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
const detailKey = (cfg, n) => `${cfg.repo}#${n}:detail`;
async function loadPullDetail(cfg, n, force = false, now = Date.now()) {
  if (force) dropGithubCache(detailKey(cfg, n));
  const r = await cached(detailKey(cfg, n), () => fetchDetail(cfg, n), now, false, DETAIL_TTL_MS);
  const commits = await loadPullCommits(cfg, n, now).catch(() => []);
  return { ...r.value, commits, stale: r.stale };
}
function planOf(detail, cfg, hasToken, broken = /* @__PURE__ */ new Set()) {
  return mergePlan({
    pull: { number: detail.number, state: detail.state, draft: detail.draft, mergeable: detail.mergeable, checks: detail.checks.state, base: detail.base, broken: broken.has(detail.number) },
    branch: cfg.branch,
    stack: detail.stack ? { base: detail.stack.base, members: detail.stack.members.map((m) => ({ ...m, broken: broken.has(m.number) })) } : null,
    hasToken
  });
}
const pullNumbers = (d) => {
  var _a, _b;
  return [d.number, ...(_b = (_a = d.stack) == null ? void 0 : _a.members.map((m) => m.number)) != null ? _b : []];
};
function mergeToken(cfg, d) {
  var _a;
  return { source: deployTokenSource(cfg, d), login: ((_a = d.own) == null ? void 0 : _a.token) ? d.own.login : null };
}
async function asyncCall(cfg, method, path, body) {
  let res;
  try {
    res = await fetch(`${cfg.apiBase}/repos/${cfg.repo}${path}`, {
      method,
      headers: { ...ghHeaders(cfg, ASYNC_VERSION), ...body ? { "Content-Type": "application/json" } : {} },
      body: body ? JSON.stringify(body) : void 0,
      signal: AbortSignal.timeout(TIMEOUT_MS * 3)
    });
  } catch {
    throw new GithubError("GitHub ist gerade nicht erreichbar.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new GithubError("Das GitHub-Token ist ung\xFCltig oder abgelaufen.", 502);
  if ((res.status === 403 || res.status === 429) && res.headers.get("x-ratelimit-remaining") === "0") {
    throw new GithubError("Das Abfragelimit von GitHub ist erreicht. Sp\xE4ter erneut versuchen.", 503);
  }
  return { status: res.status, data };
}
const toRun = (data) => {
  var _a, _b, _c, _d, _e, _f, _g, _h;
  return {
    state: (_a = data.status) != null ? _a : "pending",
    uuid: (_c = (_b = data.details) == null ? void 0 : _b.uuid) != null ? _c : null,
    message: (_f = (_e = (_d = data.details) == null ? void 0 : _d.message) != null ? _e : data.message) != null ? _f : null,
    sha: (_h = (_g = data.details) == null ? void 0 : _g.sha) != null ? _h : null
  };
};
async function startMerge(cfg, n, sha, single) {
  var _a, _b;
  const { status, data } = await asyncCall(cfg, "PUT", `/pulls/${n}/merge-async`, { sha, merge_method: "merge" });
  if (status === 200 || status === 202) return toRun(data);
  if (status === 404 && single) {
    const res = await ghWrite(cfg, "PUT", `/pulls/${n}/merge`, { merge_method: "merge", sha });
    return { state: res.merged === false ? "failed" : "merged", uuid: null, message: (_a = res.message) != null ? _a : null, sha: (_b = res.sha) != null ? _b : null };
  }
  if (status === 403 || status === 404) {
    throw new GithubError("Das GitHub-Token darf das nicht. N\xF6tig sind \u201EPull requests: Read and write\u201C und \u201EContents: Read and write\u201C.", 403);
  }
  if (status === 409) throw new GithubError(`F\xFCr diesen PR l\xE4uft schon ein Merge${data.message ? ` (${data.message})` : ""}.`, 409);
  throw new GithubError(`GitHub lehnt ab${data.message ? `: ${data.message}` : ` (Status ${status})`}.`, status === 422 || status === 400 ? 400 : 409);
}
function dropAfterMerge(cfg) {
  dropGithubCache(`${cfg.repo}@`);
  dropGithubCache(`${cfg.repo}#`);
  dropGithubCache(`${cfg.repo}:deploy`);
}
const MergeBody = z.object({
  sha: z.string().regex(/^[0-9a-f]{40}$/i),
  force: z.boolean().default(false)
});
async function mergePull(db, actor, cfg, d, n, raw) {
  const body = MergeBody.parse(raw);
  const write = writeConfig(cfg, d);
  const detail = await loadPullDetail(cfg, n, true);
  if (detail.stale) throw new ServiceError("GitHub ist gerade nicht erreichbar. Bitte gleich erneut versuchen.", 503);
  const plan = planOf(detail, cfg, Boolean(write.token), await brokenPulls(db, pullNumbers(detail)));
  if (plan.blockers.length) throw new ServiceError(plan.blockers.join(" "), 409);
  if (detail.head.sha.toLowerCase() !== body.sha.toLowerCase()) {
    throw new ServiceError("Der PR hat inzwischen neue Commits. Bitte die Ansicht neu laden und erneut pr\xFCfen.", 409);
  }
  if (plan.warnings.length && !body.force) throw new ServiceError(`${plan.warnings.join(" ")} Nur mit \u201ETrotzdem mergen\u201C.`, 409);
  const run = await startMerge(write, n, detail.head.sha, plan.numbers.length === 1);
  await db.insert(auditLog).values({
    actorId: actor.id,
    action: "github.merge",
    entity: "github_pull",
    entityId: String(n),
    data: { numbers: plan.numbers, sha: detail.head.sha, force: body.force, warnings: plan.warnings, uuid: run.uuid, state: run.state, ...tokenData(mergeToken(cfg, d)) }
  });
  if (run.state === "merged") dropAfterMerge(cfg);
  return { ...run, numbers: plan.numbers };
}
const tokenData = (t) => ({ token: t.source, tokenLogin: t.login });
async function mergeRunStatus(cfg, d, n, uuid) {
  if (!/^[\w-]{1,80}$/.test(uuid)) throw new ServiceError("Unbekannter Merge.", 400);
  const write = writeConfig(cfg, d);
  const { status, data } = await asyncCall(write, "GET", `/pulls/${n}/merge-async/${encodeURIComponent(uuid)}`);
  if (status === 404) throw new ServiceError("GitHub kennt diesen Merge nicht (mehr).", 404);
  if (status !== 200) throw new GithubError(`GitHub antwortet mit Status ${status}.`);
  const run = toRun(data);
  if (run.state === "merged") dropAfterMerge(cfg);
  return { ...run, uuid };
}

const ReviewInput = z.object({
  verdict: z.enum(PULL_REVIEW_VERDICTS),
  comment: z.string().trim().max(2e3, "Kommentar h\xF6chstens 2000 Zeichen.").default(""),
  /** Stand, den die Person gesehen und getestet hat */
  sha: z.string().regex(/^[0-9a-f]{40}$/i),
  /** nur bei „fehlerhaft“: BUG-Ticket anlegen */
  ticket: z.object({
    priority: z.enum(WISH_PRIORITIES).default("high"),
    assignToMe: z.boolean().default(true)
  }).nullable().default(null)
});
async function loadPullReviews(db, number) {
  const rows = await db.select({
    r: githubPullReview,
    by: member.callsign,
    kind: portalWish.kind,
    seq: portalWish.seq
  }).from(githubPullReview).leftJoin(member, eq(member.id, githubPullReview.memberId)).leftJoin(portalWish, eq(portalWish.id, githubPullReview.wishId)).where(eq(githubPullReview.number, number)).orderBy(desc(githubPullReview.createdAt), desc(githubPullReview.id));
  return rows.map((x) => ({
    id: x.r.id,
    verdict: x.r.verdict,
    comment: x.r.comment,
    headSha: x.r.headSha,
    by: x.by,
    byId: x.r.memberId,
    at: x.r.createdAt.toISOString(),
    ticket: x.kind && x.seq ? wishKey(x.kind, x.seq) : null
  }));
}
async function latestPullReviews(db, numbers) {
  const out = /* @__PURE__ */ new Map();
  if (!numbers.length) return out;
  const rows = await db.select({ r: githubPullReview, by: member.callsign }).from(githubPullReview).leftJoin(member, eq(member.id, githubPullReview.memberId)).where(inArray(githubPullReview.number, [...new Set(numbers)])).orderBy(desc(githubPullReview.createdAt), desc(githubPullReview.id));
  for (const { r, by } of rows) {
    if (!out.has(r.number)) out.set(r.number, { verdict: r.verdict, headSha: r.headSha, by, at: r.createdAt.toISOString(), comment: r.comment });
  }
  return out;
}
async function brokenPulls(db, numbers) {
  const latest = await latestPullReviews(db, numbers);
  return new Set([...latest].filter(([, r]) => r.verdict === "broken").map(([n]) => n));
}
async function addPullReview(db, actor, cfg, n, raw, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c;
  const i = ReviewInput.parse(raw);
  if (i.ticket && i.verdict !== "broken") throw new ServiceError("Ein Ticket gibt es nur bei \u201Efehlerhaft\u201C.", 400);
  const detail = await loadPullDetail(cfg, n);
  let ticket = null;
  if (i.ticket) {
    const draft = pullBugDraft({ number: n, title: detail.title, url: detail.url, sha: i.sha, comment: i.comment });
    const created = await createTicket(db, actor, {
      kind: "bug",
      title: draft.title,
      body: draft.body,
      priority: i.ticket.priority,
      assigneeIds: i.ticket.assignToMe ? [actor.id] : []
    }, now);
    ticket = { id: created.id, key: created.key };
    await db.insert(portalWishEntry).values({ wishId: created.id, authorId: actor.id, type: "event", internal: true, body: `Aus dem Test von PR #${n} angelegt`, createdAt: now });
  }
  const [res] = await db.insert(githubPullReview).values({
    number: n,
    verdict: i.verdict,
    comment: i.comment,
    headSha: i.sha.toLowerCase(),
    memberId: actor.id,
    wishId: (_a = ticket == null ? void 0 : ticket.id) != null ? _a : null,
    createdAt: now
  });
  await db.insert(auditLog).values({
    actorId: actor.id,
    action: "github.review",
    entity: "github_pull",
    entityId: String(n),
    data: { verdict: i.verdict, sha: i.sha, ticket: (_b = ticket == null ? void 0 : ticket.key) != null ? _b : null }
  });
  return { id: res.insertId, ticket: (_c = ticket == null ? void 0 : ticket.key) != null ? _c : null };
}
async function deletePullReview(db, actor, n, id) {
  const [r] = await db.select().from(githubPullReview).where(and(eq(githubPullReview.id, id), eq(githubPullReview.number, n)));
  if (!r) throw new ServiceError("Vermerk nicht gefunden.", 404);
  await db.delete(githubPullReview).where(eq(githubPullReview.id, id));
  await db.insert(auditLog).values({
    actorId: actor.id,
    action: "github.review.delete",
    entity: "github_pull",
    entityId: String(n),
    data: { verdict: r.verdict, sha: r.headSha, by: r.memberId }
  });
  return { ok: true };
}

export { MergeBody as M, ReviewInput as R, loadPullDetail as a, brokenPulls as b, loadPullReviews as c, planOf as d, mergeRunStatus as e, mergePull as f, addPullReview as g, deletePullReview as h, latestPullReviews as l, mergeToken as m, pullNumbers as p };
//# sourceMappingURL=github-pull-reviews.mjs.map
