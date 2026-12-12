import { iN as memberPresence, iO as recapWindow, iP as lastWeekPick, bU as loadRanks, aj as member, eJ as recordEntry, dT as operation, hB as aar, aU as mission, f1 as milestone, hG as memberMilestone, e5 as modsetVersion, hc as changelogEntry, dB as berlinDate, iQ as addDays, eV as participation, hD as personFeedback, d as defineEventHandler, r as requireMember, X as setHeader, u as useDb } from '../../../nitro/nitro.mjs';
import { eq, and, inArray, isNull, gte, sql, ne } from 'drizzle-orm';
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

const FILL_DAYS = 14;
const FILL_TO = 4;
const MAX_ITEMS = 12;
const dayFmt = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit" });
const dayLabel = (d) => dayFmt.format(d).replace(",", "");
async function recapItems(db, from) {
  const ranks = await loadRanks(db);
  const [records, aars, missions, milestones, modsets, changes] = await Promise.all([
    db.select({ kind: recordEntry.kind, at: recordEntry.createdAt, id: member.id, callsign: member.callsign, rankId: member.rankId }).from(recordEntry).innerJoin(member, eq(member.id, recordEntry.memberId)).where(and(inArray(recordEntry.kind, ["BEF\xD6RDERUNG", "EINTRITT"]), isNull(recordEntry.importRef), gte(recordEntry.createdAt, from), isNull(member.dischargedOn), eq(member.kind, "person"))),
    db.select({ at: aar.finalizedAt, id: operation.id, title: operation.title }).from(aar).innerJoin(operation, eq(operation.id, aar.operationId)).where(and(eq(aar.status, "final"), gte(aar.finalizedAt, from))),
    db.select({ at: mission.publishedAt, id: mission.id, title: mission.title, startsAt: mission.startsAt }).from(mission).where(and(eq(mission.status, "published"), gte(mission.publishedAt, from))),
    db.select({ at: memberMilestone.createdAt, id: member.id, callsign: member.callsign, name: milestone.name }).from(memberMilestone).innerJoin(member, eq(member.id, memberMilestone.memberId)).innerJoin(milestone, eq(milestone.id, memberMilestone.milestoneId)).where(and(gte(memberMilestone.createdAt, from), isNull(member.dischargedOn))),
    db.select({ at: modsetVersion.createdAt, version: modsetVersion.version }).from(modsetVersion).where(gte(modsetVersion.createdAt, from)),
    db.select({ at: changelogEntry.createdAt, title: changelogEntry.title }).from(changelogEntry).where(gte(changelogEntry.createdAt, from))
  ]);
  const items = [
    ...records.map((r) => {
      var _a, _b;
      return r.kind === "BEF\xD6RDERUNG" ? { kind: "promotion", at: r.at, to: `/portal/mitglieder/${r.id}`, text: `${r.callsign} ist jetzt ${(_b = r.rankId ? (_a = ranks.byId.get(r.rankId)) == null ? void 0 : _a.name : null) != null ? _b : "bef\xF6rdert"}` } : { kind: "join", at: r.at, to: `/portal/mitglieder/${r.id}`, text: `Willkommen, ${r.callsign}` };
    }),
    ...aars.map((a) => ({ kind: "aar", at: a.at, to: `/portal/einsaetze/${a.id}`, text: `AAR zu ${a.title} ver\xF6ffentlicht` })),
    ...missions.map((m) => ({ kind: "mission", at: m.at, to: `/portal/missionen/${m.id}`, text: `Neue Mission: ${m.title} (${dayLabel(m.startsAt)})` })),
    ...milestones.map((m) => ({ kind: "milestone", at: m.at, to: `/portal/mitglieder/${m.id}`, text: `${m.callsign}: Meilenstein \u201E${m.name}\u201C` })),
    ...modsets.map((m) => ({ kind: "modset", at: m.at, to: "/portal/modset", text: `Modset ${m.version} ver\xF6ffentlicht` })),
    ...changes.map((c) => ({ kind: "changelog", at: c.at, to: "/portal/changelog", text: `Neu im Portal: ${c.title}` }))
  ];
  return items.sort((a, b) => b.at.getTime() - a.at.getTime());
}
async function dashboardRecap(db, memberId, now = /* @__PURE__ */ new Date(), opts = {}) {
  var _a, _b;
  const [marks] = await db.select({ seenAt: memberPresence.dashboardSeenAt, since: memberPresence.dashboardSince }).from(memberPresence).where(eq(memberPresence.memberId, memberId));
  const win = recapWindow({ seenAt: (_a = marks == null ? void 0 : marks.seenAt) != null ? _a : null, since: (_b = marks == null ? void 0 : marks.since) != null ? _b : null }, now);
  if (!opts.readOnly) {
    await db.insert(memberPresence).values({ memberId, lastSeenAt: now, dashboardSeenAt: win.next.seenAt, dashboardSince: win.next.since }).onDuplicateKeyUpdate({ set: { dashboardSeenAt: win.next.seenAt, dashboardSince: win.next.since } });
  }
  const fillFrom = new Date(now.getTime() - FILL_DAYS * 864e5);
  const all = await recapItems(db, win.since < fillFrom ? win.since : fillFrom);
  const fresh = all.filter((i) => i.at >= win.since).slice(0, MAX_ITEMS).map((i) => ({ ...i, fresh: true }));
  const older = all.filter((i) => i.at < win.since).slice(0, Math.max(0, FILL_TO - fresh.length)).map((i) => ({ ...i, fresh: false }));
  return {
    since: win.since,
    firstVisit: win.firstVisit,
    freshCount: fresh.length,
    items: [...fresh, ...older],
    me: await ownNumbers(db, memberId, now),
    /** Einsatz-Galerie: Bild der letzten Woche (meiste Stimmen) */
    galleryWeek: await lastWeekPick(db, now)
  };
}
async function ownNumbers(db, memberId, now = /* @__PURE__ */ new Date()) {
  var _a;
  const today = berlinDate(now);
  const weeks = 10;
  const dow = ((/* @__PURE__ */ new Date(`${today}T12:00:00Z`)).getUTCDay() + 6) % 7;
  const monday = addDays(today, -dow);
  const first = addDays(monday, -7 * (weeks - 1));
  const from30 = addDays(today, -29);
  const rows = await db.select({
    date: operation.date,
    hours: sql`COALESCE(${participation.creditHours}, ${operation.creditHours})`.mapWith(Number)
  }).from(participation).innerJoin(operation, eq(operation.id, participation.operationId)).where(and(eq(participation.memberId, memberId), gte(operation.date, first < from30 ? first : from30), ne(operation.type, "training")));
  const [fb] = await db.select({ n: sql`COUNT(*)`.mapWith(Number) }).from(personFeedback).where(and(eq(personFeedback.toMemberId, memberId), gte(personFeedback.at, new Date(now.getTime() - 30 * 864e5))));
  const last30 = rows.filter((r) => r.date >= from30);
  const perWeek = Array.from({ length: weeks }, () => 0);
  for (const r of rows) {
    if (r.date < first) continue;
    const i = Math.floor((Date.parse(`${r.date}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / (7 * 864e5));
    if (i >= 0 && i < weeks) perWeek[i] += r.hours;
  }
  return {
    operations: last30.length,
    hours: Math.round(last30.reduce((a, r) => a + r.hours, 0) * 10) / 10,
    feedback: (_a = fb == null ? void 0 : fb.n) != null ? _a : 0,
    perWeek: perWeek.map((h) => Math.round(h * 10) / 10)
  };
}

const recap_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  setHeader(event, "cache-control", "no-store");
  return dashboardRecap(useDb(), auth.memberId, /* @__PURE__ */ new Date(), { readOnly: !!auth.viewAs });
});

export { recap_get as default };
//# sourceMappingURL=recap.get.mjs.map
