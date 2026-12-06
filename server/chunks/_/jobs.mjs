import { aO as outbox, aP as jobRun, u as useDb } from './db.mjs';
import { J as sendDirectMessage, D as useDiscordConfig } from './auth.mjs';
import { p as purgeInterviewRequests } from './interviews.mjs';
import { a as autoAssignDue } from './mission-actions.mjs';
import { and, eq, lte, asc, or, isNull, lt } from 'drizzle-orm';
import { a as purgeIpAddresses, b as purgeFormerMembers } from './privacy.mjs';
import { a7 as decayOffenses } from './aar.mjs';

const MAX_ATTEMPTS = 5;
const STALE_MS = 24 * 36e5;
async function processOutbox(db, cfg, now = /* @__PURE__ */ new Date(), send2 = sendDirectMessage) {
  const rows = await db.select().from(outbox).where(and(eq(outbox.status, "pending"), eq(outbox.kind, "discord.dm"), lte(outbox.runAfter, now))).orderBy(asc(outbox.id)).limit(20);
  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    const { discordId, content } = row.payload;
    const stale = now.getTime() - row.createdAt.getTime() > STALE_MS;
    if (!discordId || !content || !cfg.botToken && stale) {
      await db.update(outbox).set({ status: "failed", lastError: cfg.botToken ? "Ung\xFCltiger Auftrag" : "Kein Bot-Token gesetzt", processedAt: now }).where(eq(outbox.id, row.id));
      failed++;
      continue;
    }
    if (!cfg.botToken) continue;
    try {
      await send2(cfg, discordId, content);
      await db.update(outbox).set({ status: "done", attempts: row.attempts + 1, processedAt: now, lastError: null }).where(eq(outbox.id, row.id));
      sent++;
    } catch (e) {
      const attempts = row.attempts + 1;
      const giveUp = attempts >= MAX_ATTEMPTS || stale;
      await db.update(outbox).set({
        status: giveUp ? "failed" : "pending",
        attempts,
        lastError: e instanceof Error ? e.message.slice(0, 500) : String(e),
        // Wartezeit wächst: 2, 4, 8, 16 Minuten
        runAfter: new Date(now.getTime() + 2 ** attempts * 6e4),
        processedAt: giveUp ? now : null
      }).where(eq(outbox.id, row.id));
      if (giveUp) failed++;
    }
  }
  return { sent, failed };
}

const MINUTE = 6e4;
const HOUR = 60 * MINUTE;
const DAILY_RETRY_MS = 10 * MINUTE;
const JOBS = [
  {
    // MI-25: „Ja“ ohne Slot zum Missionsbeginn verteilen
    name: "missions:autoassign",
    staleAfterMs: 5 * MINUTE,
    leaseMs: 5 * MINUTE,
    async run({ db }, now) {
      const result = await autoAssignDue(db, now);
      for (const r of result) console.info(`[missions:autoassign] Mission ${r.missionId}: ${r.placed} verteilt, ${r.left} ohne passenden Slot`);
      return result;
    }
  },
  {
    name: "discord:outbox",
    staleAfterMs: 5 * MINUTE,
    leaseMs: 5 * MINUTE,
    async run({ db, discord }, now) {
      const res = await processOutbox(db, discord, now);
      if (res.sent || res.failed) console.info(`[discord:outbox] ${res.sent} DMs verschickt, ${res.failed} verworfen`);
      return res;
    }
  },
  {
    // SA-15: Punkteabbau der Sanktionsmatrix, je abgebautem Vergehen ein Akteneintrag
    name: "sanctions:decay",
    dailyAtUtc: "03:15",
    staleAfterMs: 26 * HOUR,
    leaseMs: 30 * MINUTE,
    async run({ db }, now) {
      const n = await decayOffenses(db, now);
      if (n) console.info(`[sanctions:decay] ${n} Vergehen vollst\xE4ndig abgebaut`);
      return n;
    }
  },
  {
    // Löschfristen aus der Datenschutzerklärung: IP-Adressen nach 90 Tagen, abgelaufene Sitzungen (DS-02),
    // Konto und Akte 12 Monate nach dem Austritt (DS-12), Terminanfragen von Anwärtern nach 90 Tagen
    name: "privacy:retention",
    dailyAtUtc: "03:30",
    staleAfterMs: 26 * HOUR,
    leaseMs: 30 * MINUTE,
    async run({ db }, now) {
      const ips = await purgeIpAddresses(db, now);
      const former = await purgeFormerMembers(db, now);
      const interviews = await purgeInterviewRequests(db, now);
      if (ips.loginIps || ips.sessions || ips.sessionIps || former || interviews) {
        console.info(`[privacy:retention] ${ips.loginIps} Login-IPs, ${ips.sessions} Sitzungen, ${ips.sessionIps} Sitzungs-IPs, ${former} Ehemalige, ${interviews} Terminanfragen gel\xF6scht`);
      }
      return { ...ips, former, interviews };
    }
  }
];
function lastSlot(dailyAtUtc, now) {
  const [h, m] = dailyAtUtc.split(":").map(Number);
  const slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h, m));
  if (slot > now) slot.setUTCDate(slot.getUTCDate() - 1);
  return slot;
}
function isDue(job, state, now) {
  if (!job.dailyAtUtc) return true;
  const slot = lastSlot(job.dailyAtUtc, now);
  if ((state == null ? void 0 : state.lastOkAt) && state.lastOkAt >= slot) return false;
  if ((state == null ? void 0 : state.lastRunAt) && state.lastRunAt >= slot && now.getTime() - state.lastRunAt.getTime() < DAILY_RETRY_MS) return false;
  return true;
}
function jobHealthOf(states, now, since) {
  return JOBS.map((job) => {
    var _a, _b, _c, _d;
    const st = states.get(job.name);
    const from = (_a = st == null ? void 0 : st.lastOkAt) != null ? _a : since;
    return {
      name: job.name,
      lastOk: (_c = (_b = st == null ? void 0 : st.lastOkAt) == null ? void 0 : _b.toISOString()) != null ? _c : null,
      lastError: (_d = st == null ? void 0 : st.lastError) != null ? _d : null,
      stale: now.getTime() - from.getTime() > job.staleAfterMs
    };
  });
}
async function loadJobStates(db) {
  const rows = await db.select().from(jobRun);
  return new Map(rows.map((r) => [r.name, { lastRunAt: r.lastRunAt, lastOkAt: r.lastOkAt, lastError: r.lastError }]));
}
async function acquireJob(db, name, now, leaseMs) {
  await db.insert(jobRun).ignore().values({ name });
  const [res] = await db.update(jobRun).set({ lockedUntil: new Date(now.getTime() + leaseMs), lastRunAt: now }).where(and(eq(jobRun.name, name), or(isNull(jobRun.lockedUntil), lt(jobRun.lockedUntil, now))));
  return res.affectedRows === 1;
}
async function finishJob(db, name, error, now = /* @__PURE__ */ new Date()) {
  await db.update(jobRun).set(error ? { lastError: error.slice(0, 2e3), lockedUntil: null } : { lastOkAt: now, lastError: null, lockedUntil: null }).where(eq(jobRun.name, name));
}
async function runDueJobs(ctx, now = /* @__PURE__ */ new Date(), jobs = JOBS) {
  const states = await loadJobStates(ctx.db);
  const out = [];
  for (const job of jobs) {
    if (!isDue(job, states.get(job.name), now)) {
      out.push({ name: job.name, status: "not-due" });
      continue;
    }
    if (!await acquireJob(ctx.db, job.name, now, job.leaseMs)) {
      out.push({ name: job.name, status: "locked" });
      continue;
    }
    try {
      const result = await job.run(ctx, now);
      await finishJob(ctx.db, job.name, null);
      out.push({ name: job.name, status: "ok", result });
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      console.error(`[${job.name}] fehlgeschlagen:`, e);
      await finishJob(ctx.db, job.name, error).catch((err) => console.error(`[${job.name}] Ergebnis nicht gespeichert:`, err));
      out.push({ name: job.name, status: "error", error });
    }
  }
  return out;
}

const startedAt = /* @__PURE__ */ new Date();
function useJobContext() {
  return { db: useDb(), discord: useDiscordConfig() };
}
async function jobHealth(now = /* @__PURE__ */ new Date()) {
  return jobHealthOf(await loadJobStates(useDb()), now, startedAt);
}
function uptimeSeconds(now = /* @__PURE__ */ new Date()) {
  return Math.round((now.getTime() - startedAt.getTime()) / 1e3);
}

export { uptimeSeconds as a, jobHealth as j, runDueJobs as r, useJobContext as u };
//# sourceMappingURL=jobs.mjs.map
