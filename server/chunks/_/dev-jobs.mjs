import { kk as loadTick, kl as jobRunLog, gi as JOBS, km as jobState, kn as jobFailStreak, ko as jobNextRun, kp as jobBars, kq as jobScheduleText, kr as jobText, ks as jobTickState, cy as jobRun, kt as JOB_LOG_BARS, ku as DAILY_RETRY_MS, F as ServiceError, gj as runDueJobs, kv as jobResultText, L as auditLog } from '../nitro/nitro.mjs';
import { sql, count, gte, eq, desc, and, gt } from 'drizzle-orm';

const DAY = 864e5;
async function loadRunStates(db) {
  const rows = await db.select().from(jobRun);
  return new Map(rows.map((r) => [r.name, r]));
}
async function recentRuns(db, job, limit) {
  const rows = await db.select({
    startedAt: jobRunLog.startedAt,
    durationMs: jobRunLog.durationMs,
    ok: jobRunLog.ok,
    result: jobRunLog.result,
    error: jobRunLog.error,
    manual: jobRunLog.manual
  }).from(jobRunLog).where(eq(jobRunLog.job, job)).orderBy(desc(jobRunLog.startedAt), desc(jobRunLog.id)).limit(limit);
  return rows;
}
async function failingSince(db, job, lastOkAt) {
  var _a, _b;
  const [row] = await db.select({ since: sql`min(${jobRunLog.startedAt})`.mapWith(jobRunLog.startedAt), n: count() }).from(jobRunLog).where(and(eq(jobRunLog.job, job), eq(jobRunLog.ok, false), lastOkAt ? gt(jobRunLog.startedAt, lastOkAt) : void 0));
  return { since: (_a = row == null ? void 0 : row.since) != null ? _a : null, count: (_b = row == null ? void 0 : row.n) != null ? _b : 0 };
}
async function loadJobsSummary(db, now = /* @__PURE__ */ new Date()) {
  var _a, _b;
  const [states, tick] = await Promise.all([loadRunStates(db), loadTick(db)]);
  const failingJobs = JOBS.filter((j) => {
    var _a2;
    return !!((_a2 = states.get(j.name)) == null ? void 0 : _a2.lastError);
  });
  const failing = await Promise.all(failingJobs.map(async (j) => {
    var _a2, _b2, _c, _d;
    const st = states.get(j.name);
    const f = await failingSince(db, j.name, st.lastOkAt);
    return {
      name: j.name,
      text: jobText(j.name),
      error: (_a2 = st.lastError) != null ? _a2 : "",
      since: (_d = (_c = (_b2 = f.since) != null ? _b2 : st.lastRunAt) == null ? void 0 : _c.toISOString()) != null ? _d : null,
      count: f.count,
      next: jobNextRun(j, st, now, DAILY_RETRY_MS).at.toISOString()
    };
  }));
  return {
    now: now.toISOString(),
    total: JOBS.length,
    failing,
    tickAt: (_a = tick == null ? void 0 : tick.at.toISOString()) != null ? _a : null,
    tick: jobTickState((_b = tick == null ? void 0 : tick.at) != null ? _b : null, now)
  };
}
async function loadJobsPage(db, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c;
  const since24h = new Date(now.getTime() - DAY);
  const [states, tick, stats, runs] = await Promise.all([
    loadRunStates(db),
    loadTick(db),
    db.select({
      job: jobRunLog.job,
      n: count(),
      errors: sql`sum(case when ${jobRunLog.ok} then 0 else 1 end)`,
      avgMs: sql`avg(${jobRunLog.durationMs})`
    }).from(jobRunLog).where(gte(jobRunLog.startedAt, since24h)).groupBy(jobRunLog.job),
    Promise.all(JOBS.map((j) => recentRuns(db, j.name, JOB_LOG_BARS)))
  ]);
  const statOf = new Map(stats.map((r) => {
    var _a2;
    return [r.job, { runs: r.n, errors: Number((_a2 = r.errors) != null ? _a2 : 0), avgMs: r.avgMs === null ? null : Math.round(Number(r.avgMs)) }];
  }));
  const jobs = await Promise.all(JOBS.map(async (j, i) => {
    var _a2, _b2, _c2, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m;
    const st = states.get(j.name);
    const list = runs[i];
    const { state, running } = jobState(st, list, now);
    let fail = null;
    if (state === "err") {
      const streak = jobFailStreak(list);
      const f = streak.complete ? { since: streak.since, count: streak.count } : await failingSince(db, j.name, (_a2 = st == null ? void 0 : st.lastOkAt) != null ? _a2 : null);
      fail = { since: (_d = (_c2 = (_b2 = f.since) != null ? _b2 : st == null ? void 0 : st.lastRunAt) == null ? void 0 : _c2.toISOString()) != null ? _d : null, count: Math.max(1, f.count) };
    }
    const last = (_e = list[0]) != null ? _e : null;
    const next = jobNextRun(j, st, now, DAILY_RETRY_MS);
    return {
      name: j.name,
      text: jobText(j.name),
      schedule: jobScheduleText(j, now),
      daily: !!j.dailyAtUtc,
      state,
      running,
      last: last ? { at: last.startedAt.toISOString(), ms: last.durationMs, ok: last.ok, result: (_f = last.result) != null ? _f : null, manual: !!last.manual } : null,
      lastRunAt: (_h = (_g = st == null ? void 0 : st.lastRunAt) == null ? void 0 : _g.toISOString()) != null ? _h : null,
      lastOkAt: (_j = (_i = st == null ? void 0 : st.lastOkAt) == null ? void 0 : _i.toISOString()) != null ? _j : null,
      lastError: (_l = st == null ? void 0 : st.lastError) != null ? _l : last && !last.ok ? (_k = last.error) != null ? _k : null : null,
      fail,
      next: { at: next.at.toISOString(), backoff: next.backoff },
      bars: jobBars(list),
      stats: (_m = statOf.get(j.name)) != null ? _m : { runs: 0, errors: 0, avgMs: null },
      leaseMs: j.leaseMs,
      staleAfterMs: j.staleAfterMs
    };
  }));
  jobs.sort((a, b) => Number(b.state === "err") - Number(a.state === "err"));
  return {
    now: now.toISOString(),
    tick: { at: (_a = tick == null ? void 0 : tick.at.toISOString()) != null ? _a : null, source: (_b = tick == null ? void 0 : tick.source) != null ? _b : null, state: jobTickState((_c = tick == null ? void 0 : tick.at) != null ? _c : null, now) },
    jobs
  };
}
const WAIT_MS = 15e3;
async function runJobNow(db, actor, ctx, name, wait = WAIT_MS) {
  const job = JOBS.find((j) => j.name === name);
  if (!job) throw new ServiceError("Diesen Job gibt es nicht.", 404);
  const start = Date.now();
  let out = (await runDueJobs(ctx, /* @__PURE__ */ new Date(), [job], { force: true, manual: true }))[0];
  while (out.status === "locked" && Date.now() - start < wait) {
    await new Promise((r) => setTimeout(r, 1e3));
    out = (await runDueJobs(ctx, /* @__PURE__ */ new Date(), [job], { force: true, manual: true }))[0];
  }
  const res = out.status === "ok" ? { status: "ok", ms: out.ms, result: jobResultText(name, out.result) } : out.status === "error" ? { status: "error", ms: out.ms, error: out.error } : { status: "locked" };
  await db.insert(auditLog).values({ actorId: actor.id, action: "dev.job.run", entity: "job", entityId: name, data: res });
  return res;
}

export { loadJobsSummary as a, loadJobsPage as l, runJobNow as r };
//# sourceMappingURL=dev-jobs.mjs.map
