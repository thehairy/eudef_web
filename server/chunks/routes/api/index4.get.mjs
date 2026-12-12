import { aU as mission, aY as loadMaster, iB as loadMissionState, iC as missionPending, iD as memberNames, iE as pendingFactorRequests, iF as missionRejection, aj as member, iG as drillAbsenceRequest, eP as deletionRequest, dB as berlinDate, iH as addMonths, iI as interviewRequest, iJ as openInterviewCount, dT as operation, hB as aar, eV as participation, iK as waitingWishes, d as defineEventHandler, r as requireMember, u as useDb } from '../../nitro/nitro.mjs';
import { u as unreadFeedback } from '../../_/feedback-admin.mjs';
import { and, inArray, asc, eq, desc, gt, or, isNull, count } from 'drizzle-orm';
import 'unhead/server';
import '../../_/vue.mjs';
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

const dayFmt = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
const dayLabel = (d) => dayFmt.format(typeof d === "string" ? /* @__PURE__ */ new Date(`${d}T12:00:00Z`) : d).replace(",", "");
const shortFmt = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" });
const shortDay = (d) => shortFmt.format(d);
async function dashboardTasks(db, v, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c;
  const can = (key) => v.permissions.includes(key);
  const missions = await db.select({
    id: mission.id,
    title: mission.title,
    status: mission.status,
    startsAt: mission.startsAt,
    createdById: mission.createdById,
    changedById: mission.changedById,
    approvalNote: mission.approvalNote
  }).from(mission).where(and(inArray(mission.status, ["published", "pending_approval", "rejected"]))).orderBy(asc(mission.startsAt));
  const open = missions.filter((m) => m.startsAt > now || m.status !== "published");
  const master = await loadMaster(db);
  const pendingOf = /* @__PURE__ */ new Map();
  for (const m of open.filter((x) => x.status !== "rejected")) {
    if (m.status === "published" && m.startsAt <= now) continue;
    const st = await loadMissionState(db, m.id);
    if (!st) continue;
    const ps = missionPending(st, master);
    if (ps.pending || m.status === "pending_approval") pendingOf.set(m.id, ps.fresh.length);
  }
  const names = await memberNames(db, open.flatMap((m) => [m.createdById, m.changedById]).filter((x) => x != null));
  const approvals = can("mission.approve") ? open.filter((m) => pendingOf.has(m.id)).map((m) => {
    var _a2, _b2, _c2, _d;
    const n = (_a2 = pendingOf.get(m.id)) != null ? _a2 : 0;
    const by = m.changedById && m.changedById !== m.createdById ? `von ${(_b2 = names.get(m.changedById)) != null ? _b2 : "\u2014"} ge\xE4ndert` : `von ${(_d = names.get((_c2 = m.createdById) != null ? _c2 : 0)) != null ? _d : "\u2014"} erstellt`;
    return { id: m.id, title: m.title, date: dayLabel(m.startsAt), by, count: n === 1 ? "1 Punkt" : `${n} Punkte`, note: m.approvalNote };
  }) : [];
  const factorRequests = can("mission.manage") ? (await pendingFactorRequests(db)).map((r) => ({ ...r, date: dayLabel(r.date) })) : [];
  const waiting = open.filter((m) => pendingOf.has(m.id) && (m.createdById === v.memberId || m.changedById === v.memberId)).map((m) => ({ id: m.id, title: m.title, date: dayLabel(m.startsAt) }));
  const mineRejected = open.filter((m) => m.status === "rejected" && m.createdById === v.memberId);
  const returned = [];
  for (const m of mineRejected) {
    const [r] = await db.select({ reason: missionRejection.reason, at: missionRejection.rejectedAt, by: member.callsign, seenAt: missionRejection.seenAt }).from(missionRejection).leftJoin(member, eq(member.id, missionRejection.rejectedById)).where(eq(missionRejection.missionId, m.id)).orderBy(desc(missionRejection.id)).limit(1);
    if (!r || r.seenAt) continue;
    returned.push({ id: m.id, title: m.title, date: dayLabel(m.startsAt), reason: `\u201E${r.reason}\u201C \u2013 ${(_a = r.by) != null ? _a : "\u2014"}, ${shortDay(r.at)}` });
  }
  const absences = can("signup.offConfirm") ? await (async () => {
    const rows = await db.select({
      missionId: drillAbsenceRequest.missionId,
      memberId: drillAbsenceRequest.memberId,
      reason: drillAbsenceRequest.reason,
      requestedById: drillAbsenceRequest.requestedById,
      requestedAt: drillAbsenceRequest.requestedAt,
      title: mission.title,
      startsAt: mission.startsAt,
      name: member.callsign
    }).from(drillAbsenceRequest).innerJoin(mission, eq(mission.id, drillAbsenceRequest.missionId)).innerJoin(member, eq(member.id, drillAbsenceRequest.memberId)).where(eq(drillAbsenceRequest.status, "pending")).orderBy(asc(mission.startsAt), asc(member.callsign));
    const by = await memberNames(db, rows.map((r) => r.requestedById).filter((x) => x != null));
    return rows.map((r) => {
      var _a2;
      return {
        missionId: r.missionId,
        memberId: r.memberId,
        name: r.name,
        why: r.reason.trim() || "(kein Grund)",
        mission: `${r.title} \xB7 ${dayLabel(r.startsAt)}`,
        by: r.requestedById && r.requestedById !== r.memberId ? `abgemeldet durch ${(_a2 = by.get(r.requestedById)) != null ? _a2 : "\u2014"} am ${shortDay(r.requestedAt)}` : `selbst abgemeldet am ${shortDay(r.requestedAt)}`
      };
    });
  })() : [];
  const deletions = v.isSuperuser ? await (async () => {
    const rows = await db.select({ at: deletionRequest.requestedAt }).from(deletionRequest).where(eq(deletionRequest.status, "open"));
    const today = berlinDate(now);
    return { count: rows.length, overdue: rows.filter((r) => addMonths(berlinDate(r.at), 1) < today).length };
  })() : { count: 0, overdue: 0 };
  const interviews = can("member.onboard") ? await (async () => {
    const [next] = await db.select({ at: interviewRequest.scheduledAt, name: interviewRequest.discordName }).from(interviewRequest).where(and(eq(interviewRequest.status, "scheduled"), eq(interviewRequest.interviewerId, v.memberId), gt(interviewRequest.scheduledAt, now))).orderBy(asc(interviewRequest.scheduledAt)).limit(1);
    return { open: await openInterviewCount(db, now), next: (next == null ? void 0 : next.at) ? { at: next.at.toISOString(), name: next.name } : null };
  })() : { open: 0, next: null };
  const [last] = await db.select({ id: operation.id, title: operation.title, date: operation.date, map: operation.mapName }).from(operation).leftJoin(aar, eq(aar.operationId, operation.id)).where(or(isNull(aar.id), eq(aar.status, "final"))).orderBy(desc(operation.date), desc(operation.id)).limit(1);
  const lastAar = last ? {
    id: last.id,
    title: last.title,
    date: dayLabel(last.date),
    map: last.map || "\u2013",
    count: (_c = (_b = (await db.select({ n: count() }).from(participation).where(eq(participation.operationId, last.id)))[0]) == null ? void 0 : _b.n) != null ? _c : 0
  } : null;
  const feedback = (await unreadFeedback(db, v.memberId)).map(({ at, ...f }) => ({ ...f, date: shortDay(at) }));
  const ticketQuestions = await waitingWishes(db, v.memberId);
  return { approvals, factorRequests, waiting, returned, absences, deletions, interviews, lastAar, feedback, ticketQuestions };
}

const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  return dashboardTasks(useDb(), { memberId: auth.memberId, permissions: auth.permissions, isSuperuser: auth.card.isSuperuser });
});

export { index_get as default };
//# sourceMappingURL=index4.get.mjs.map
