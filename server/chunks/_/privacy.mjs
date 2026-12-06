import { S as ServiceError } from './member-admin.mjs';
import { j as berlinDate } from './auth.mjs';
import { d as deletionDueOn, m as mentionsName, s as snippetAround, i as ipCutoff, f as formerMemberPurgeOn, F as FORMER_MEMBER_ALIAS, a as deletedAlias, r as replaceNameDeep, b as replaceName } from './privacy2.mjs';
import { q as recordEntry, av as recordFix, ar as note, aq as personFeedback, M as missionFeedback, Z as absence, m as member, at as onboarding, ad as leave, aj as missionRejection, ab as signup, aw as slotLog, al as drillAbsenceRequest, ax as missionLog, ay as briefing, B as slotGroup, C as slotSquad, D as slot, O as operation, az as operationSignup, a7 as operationZeus, N as aar, an as aarTimeline, ao as aarSlot, G as participation, I as trainingBooking, J as specialTime, ap as eventEdit, R as promotionRequest, Q as promotionPlan, U as offenseRecord, a2 as sanctionManual, k as grantLog, g as auditLog, s as deletionRequest, aA as deletionLog, i as orgUnit, c as career, A as rank, f as area, F as role, t as externalIdentity, z as discordAccount, w as loginLog, v as session, h as memberPost, p as post, l as permission, n as permissionGrant, H as legacyHours, aB as extraHours, P as trainingCredit, $ as offense, S as rankLock, a3 as sanctionReset, ak as unlock, T as mission, a8 as slotAssignment, as as onboardingProgress, d as onboardingStep, x as accountSetting, y as discordClaim } from './db.mjs';
import { eq, asc, desc, and, inArray, sql, or, isNotNull, lt, lte } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/mysql-core';

const tsFmt = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });
const dFmt = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" });
const ts = (d) => d ? `${tsFmt.format(d)} Uhr` : "\u2014";
const dd = (d) => d ? dFmt.format(typeof d === "string" ? /* @__PURE__ */ new Date(`${d}T12:00:00Z`) : d) : "\u2014";
const h = (n) => `${String(Math.round(Number(n != null ? n : 0) * 100) / 100).replace(".", ",")} h`;
const SIGNUP_LABEL = { yes: "Ja", later: "Sp\xE4ter", no: "Nein", reserve: "Reserve", leave: "Urlaub" };
const STATUS_LABEL = {
  pending: "offen",
  approved: "best\xE4tigt",
  rejected: "abgelehnt",
  planned: "vorgemerkt",
  pronounced: "ausgesprochen",
  withdrawn: "zur\xFCckgezogen",
  open: "offen",
  done: "durchgef\xFChrt",
  unexcused: "unentschuldigt",
  excused: "entschuldigt"
};
const label = (k) => {
  var _a;
  return k ? (_a = STATUS_LABEL[k]) != null ? _a : k : "\u2014";
};
async function privacyReport(db, memberId, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d, _e, _f, _g, _h;
  const [m] = await db.select({
    callsign: member.callsign,
    joinedOn: member.joinedOn,
    lastActiveOn: member.lastActiveOn,
    lastPromotionOn: member.lastPromotionOn,
    dischargedOn: member.dischargedOn,
    dischargeReason: member.dischargeReason,
    isSuperuser: member.isSuperuser,
    rank: rank.name,
    career: career.name,
    oe: orgUnit.name
  }).from(member).leftJoin(rank, eq(rank.id, member.rankId)).leftJoin(career, eq(career.id, member.careerId)).leftJoin(orgUnit, eq(orgUnit.id, member.orgUnitId)).where(eq(member.id, memberId));
  if (!m) throw new ServiceError("Mitglied nicht gefunden.", 404);
  const sections = [];
  const add = (title, rows, note = "") => sections.push({ title, note, count: rows.length, rows: rows.map(([k, v]) => ({ k, v })) });
  const names = async (ids2) => {
    const u = [...new Set(ids2.filter((x) => x != null))];
    if (!u.length) return /* @__PURE__ */ new Map();
    return new Map((await db.select({ id: member.id, c: member.callsign }).from(member).where(inArray(member.id, u))).map((r) => [r.id, r.c]));
  };
  const areas = new Map((await db.select({ id: area.id, name: area.name }).from(area)).map((a) => [a.id, a.name]));
  const roles = new Map((await db.select({ id: role.id, name: role.name }).from(role)).map((a) => [a.id, a.name]));
  const ranks = new Map((await db.select({ id: rank.id, name: rank.name }).from(rank)).map((a) => [a.id, a.name]));
  const ids = await db.select().from(externalIdentity).where(eq(externalIdentity.memberId, memberId));
  const discordIds = ids.filter((i) => i.provider === "discord").map((i) => i.externalId);
  const accounts = discordIds.length ? await db.select().from(discordAccount).where(inArray(discordAccount.discordId, discordIds)) : [];
  const logins = await db.select().from(loginLog).where(eq(loginLog.memberId, memberId)).orderBy(desc(loginLog.at));
  const sessions = await db.select().from(session).where(eq(session.memberId, memberId)).orderBy(desc(session.lastSeenAt));
  add("Konto & Anmeldung", [
    ["Callsign", m.callsign],
    ...ids.map((i) => [`${i.provider === "discord" ? "Discord" : "TeamSpeak"}-Verkn\xFCpfung`, `${i.displayName || "\u2014"} \xB7 ID ${i.externalId} \xB7 seit ${ts(i.linkedAt)}${i.via ? ` (${i.via})` : ""}${i.confirmedAt ? "" : " \xB7 unbest\xE4tigt"}`]),
    ...accounts.map((a) => ["Discord-Konto beim letzten Login", `${a.name} (@${a.username}) \xB7 auf dem Server: ${a.onServer ? "ja" : "nein"} \xB7 Mitglieder-Rolle: ${a.hasMemberRole ? "ja" : "nein"} \xB7 gepr\xFCft ${ts(a.checkedAt)}`]),
    ["E-Mail-Adresse", "wird nicht erhoben"],
    ["Avatar", "von Discord, nicht gespeichert"],
    ...sessions.map((x) => [`Sitzung seit ${ts(x.createdAt)}`, `${x.device || "unbekanntes Ger\xE4t"}${x.ip ? ` \xB7 IP ${x.ip}` : ""} \xB7 zuletzt ${ts(x.lastSeenAt)}${x.revokedAt ? " \xB7 beendet" : x.expiresAt < now ? " \xB7 abgelaufen" : ""}`]),
    ...logins.map((l) => [`Anmeldung ${ts(l.at)}`, `${l.device || "unbekanntes Ger\xE4t"}${l.ip ? ` \xB7 IP ${l.ip}` : ""}`])
  ], "Anmelde-Protokoll mit Zeit, Ger\xE4t und IP-Adresse. IP-Adressen werden nach 90 Tagen gel\xF6scht.");
  const posts = await db.select({ title: post.name, since: memberPost.since }).from(memberPost).innerJoin(post, eq(post.id, memberPost.postId)).where(eq(memberPost.memberId, memberId));
  const direct = await db.select({ name: permission.name }).from(permissionGrant).innerJoin(permission, eq(permission.id, permissionGrant.permissionId)).where(eq(permissionGrant.memberId, memberId));
  add("Stammdaten", [
    ["Rang", (_a = m.rank) != null ? _a : "\u2014"],
    ["Laufbahn", (_b = m.career) != null ? _b : "\u2014"],
    ["Dienstposten", posts.map((p) => p.title + (p.since ? ` (seit ${dd(p.since)})` : "")).join(", ") || "\u2014"],
    ["Organisationseinheit", (_c = m.oe) != null ? _c : "\u2014"],
    ["Eintritt", dd(m.joinedOn)],
    ["Letzte Bef\xF6rderung", dd(m.lastPromotionOn)],
    ["Zuletzt aktiv", dd(m.lastActiveOn)],
    ["Status", m.dischargedOn ? `entlassen am ${dd(m.dischargedOn)}${m.dischargeReason ? ` \u2013 ${m.dischargeReason}` : ""}` : "aktiv"],
    ["Superuser", m.isSuperuser ? "ja" : "nein"],
    ["Direkt vergebene Funktionen", direct.map((d) => d.name).join(", ") || "\u2014"]
  ]);
  const parts = await db.select({
    date: operation.date,
    title: operation.title,
    role: participation.roleName,
    area: participation.areaId,
    credit: participation.creditHours,
    opCredit: operation.creditHours
  }).from(participation).innerJoin(operation, eq(operation.id, participation.operationId)).where(eq(participation.memberId, memberId)).orderBy(desc(operation.date));
  const legacy = await db.select().from(legacyHours).where(eq(legacyHours.memberId, memberId));
  const extra = await db.select().from(extraHours).where(eq(extraHours.memberId, memberId));
  const special = await db.select().from(specialTime).where(eq(specialTime.memberId, memberId)).orderBy(desc(specialTime.at));
  const trainings = await db.select({ title: trainingBooking.title, date: trainingBooking.date, hours: trainingBooking.hours, area: trainingBooking.areaId }).from(trainingCredit).innerJoin(trainingBooking, eq(trainingBooking.id, trainingCredit.bookingId)).where(eq(trainingCredit.memberId, memberId));
  add("Eins\xE4tze & Zeiten", [
    ["Erfasste Eins\xE4tze", String(parts.length)],
    ...parts.map((p) => {
      var _a2, _b2;
      return [`Einsatz ${dd(p.date)}`, `${p.title} \xB7 ${p.role} \xB7 ${(_a2 = areas.get(p.area)) != null ? _a2 : "\u2014"} \xB7 ${h((_b2 = p.credit) != null ? _b2 : p.opCredit)}`];
    }),
    ...trainings.map((t) => {
      var _a2;
      return [`Ausbildung ${dd(t.date)}`, `${t.title} \xB7 ${(_a2 = areas.get(t.area)) != null ? _a2 : "\u2014"} \xB7 ${h(t.hours)}`];
    }),
    ...legacy.map((l) => {
      var _a2;
      return [`Altstunden ${(_a2 = areas.get(l.areaId)) != null ? _a2 : "\u2014"}`, h(l.hours)];
    }),
    ...extra.map((x) => {
      var _a2;
      return [`Zus\xE4tzliche ${x.kind === "training" ? "Ausbildungszeit" : "Einsatzzeit"} ${ts(x.createdAt)}`, `${(_a2 = areas.get(x.areaId)) != null ? _a2 : "\u2014"} \xB7 ${h(x.hours)}`];
    }),
    ...special.map((x) => {
      var _a2;
      return [`Besondere Zeit ${ts(x.at)}`, `${(_a2 = areas.get(x.areaId)) != null ? _a2 : "\u2014"} \xB7 ${Number(x.hours) > 0 ? "+" : ""}${h(x.hours)} \xB7 ${x.reason}`];
    })
  ]);
  const recs = await db.select().from(recordEntry).where(eq(recordEntry.memberId, memberId)).orderBy(desc(recordEntry.date), desc(recordEntry.id));
  const fixes = await db.select().from(recordFix).where(eq(recordFix.memberId, memberId)).orderBy(desc(recordFix.at));
  const recBy = await names([...recs.map((r) => r.byId), ...fixes.map((f) => f.byId)]);
  add("Dienstakte", [
    ...recs.map((r) => {
      var _a2, _b2;
      return [`${dd(r.date)} \xB7 ${r.kind}`, `${r.text}${r.comment ? ` (${r.comment})` : ""} \xB7 ${(_b2 = recBy.get((_a2 = r.byId) != null ? _a2 : 0)) != null ? _b2 : r.byName || "\u2014"}`];
    }),
    ...fixes.map((f) => {
      var _a2, _b2;
      return [`Korrektur ${ts(f.at)}`, `${f.text} \xB7 ${(_b2 = recBy.get((_a2 = f.byId) != null ? _a2 : 0)) != null ? _b2 : "\u2014"}`];
    })
  ]);
  const offs = await db.select({ at: offenseRecord.at, name: offense.name, stage: offenseRecord.stage, reason: offenseRecord.reason, revokedAt: offenseRecord.revokedAt, decayedAt: offenseRecord.decayedAt }).from(offenseRecord).innerJoin(offense, eq(offense.id, offenseRecord.offenseId)).where(eq(offenseRecord.memberId, memberId)).orderBy(desc(offenseRecord.at));
  const manual = await db.select().from(sanctionManual).where(eq(sanctionManual.memberId, memberId)).orderBy(desc(sanctionManual.at));
  const locks = await db.select().from(rankLock).where(eq(rankLock.memberId, memberId));
  const resets = await db.select().from(sanctionReset).where(eq(sanctionReset.memberId, memberId));
  const abs = await db.select({ date: operation.date, title: operation.title, status: absence.status, reason: absence.reason }).from(absence).innerJoin(aar, eq(aar.id, absence.aarId)).innerJoin(operation, eq(operation.id, aar.operationId)).where(eq(absence.memberId, memberId)).orderBy(desc(operation.date));
  const resetBy = await names(resets.map((r) => r.byId));
  add("Sanktionen & Fehlen", [
    ...offs.map((o) => [`Vergehen ${ts(o.at)}`, `${o.name} \xB7 Stufe ${o.stage}${o.reason ? ` \xB7 ${o.reason}` : ""}${o.revokedAt ? " (zur\xFCckgenommen)" : o.decayedAt ? " (abgebaut)" : ""}`]),
    ...manual.map((x) => [`Sanktion ${ts(x.at)}`, `${x.reason || "manuell"}${x.revokedAt ? " (aufgehoben)" : ""}`]),
    ...locks.map((x) => [`Rangsperre ab ${ts(x.at)}`, `bis ${ts(x.until)}${x.revokedAt ? " (aufgehoben)" : ""}`]),
    ...resets.map((x) => {
      var _a2, _b2;
      return [`Z\xE4hler zur\xFCckgesetzt ${ts(x.at)}`, `durch ${(_b2 = resetBy.get((_a2 = x.byId) != null ? _a2 : 0)) != null ? _b2 : "\u2014"}`];
    }),
    ...abs.map((a) => [`Fehlen ${dd(a.date)}`, `${a.title} \xB7 ${label(a.status)}${a.reason ? ` \xB7 ${a.reason}` : ""}`])
  ]);
  const given = await db.select({ date: operation.date, title: operation.title, f: missionFeedback }).from(missionFeedback).innerJoin(aar, eq(aar.id, missionFeedback.aarId)).innerJoin(operation, eq(operation.id, aar.operationId)).where(eq(missionFeedback.memberId, memberId)).orderBy(desc(operation.date));
  const pfGiven = await db.select({ at: personFeedback.at, to: member.callsign, kind: personFeedback.kind, text: personFeedback.text }).from(personFeedback).innerJoin(member, eq(member.id, personFeedback.toMemberId)).where(eq(personFeedback.fromMemberId, memberId));
  const pfGot = await db.select().from(personFeedback).where(eq(personFeedback.toMemberId, memberId)).orderBy(desc(personFeedback.at));
  const pick = await names(given.flatMap((g) => [g.f.bestMemberId, g.f.worstMemberId]));
  add("Feedback", [
    ...given.map(({ date, title, f }) => {
      var _a2, _b2, _c2;
      return [`Missionsfeedback ${dd(date)}`, [
        title,
        `Mission ${f.ratingMission}`,
        `Zeus ${(_a2 = f.ratingZeus) != null ? _a2 : "\u2013"}`,
        `Team ${f.ratingTeam}`,
        `Teamleitung ${f.ratingLead}`,
        f.bestMemberId ? `bester Spieler ${(_b2 = pick.get(f.bestMemberId)) != null ? _b2 : "\u2014"}${f.bestReason ? ` (${f.bestReason})` : ""}` : "",
        f.worstMemberId ? `schlechtester Spieler ${(_c2 = pick.get(f.worstMemberId)) != null ? _c2 : "\u2014"}${f.worstReason ? ` (${f.worstReason})` : ""}` : "",
        [f.commentGood, f.commentChange, f.commentOther].filter(Boolean).join(" / ")
      ].filter(Boolean).join(" \xB7 ")];
    }),
    ...pfGiven.map((x) => [`Feedback an ${x.to} \xB7 ${ts(x.at)}`, `${x.kind === "praise" ? "Lob" : "Kritik"}: ${x.text}`]),
    ...pfGot.map((x) => [`Feedback an dich \xB7 ${ts(x.at)}`, `${x.kind === "praise" ? "Lob" : "Kritik"}${x.missionTitle ? ` (${x.missionTitle})` : ""}: ${x.text}`])
  ], "Feedback an dich steht ohne Absender \u2013 der geh\xF6rt zu den Daten der anderen Person.");
  const notes = await db.select().from(note).where(eq(note.memberId, memberId)).orderBy(desc(note.at));
  const noteBy = await names(notes.map((n) => n.byId));
  add("Interne Notizen der Verwaltung", notes.map((n) => {
    var _a2, _b2;
    return [`${ts(n.at)} \xB7 ${(_b2 = noteBy.get((_a2 = n.byId) != null ? _a2 : 0)) != null ? _b2 : "\u2014"}`, n.text];
  }));
  const leaves = await db.select().from(leave).where(eq(leave.memberId, memberId)).orderBy(desc(leave.fromOn));
  add("Urlaub & Abmeldungen", leaves.map((l) => [`Urlaub ${dd(l.fromOn)}\u2013${l.toOn ? dd(l.toOn) : "offen"}`, `${label(l.status)}${l.reason ? ` \xB7 ${l.reason}` : ""}`]));
  const unlocks = await db.select().from(unlock).where(eq(unlock.memberId, memberId));
  add("Slotfreigaben", unlocks.map((u) => {
    var _a2;
    return [(_a2 = roles.get(u.roleId)) != null ? _a2 : `Rolle ${u.roleId}`, `${u.level}${u.source ? ` (${u.source})` : ""}`];
  }));
  const mine = await db.select({ id: mission.id, title: mission.title, startsAt: mission.startsAt, status: signup.status, comment: signup.comment }).from(signup).innerJoin(mission, eq(mission.id, signup.missionId)).where(eq(signup.memberId, memberId));
  const slots = await db.select({ missionId: slotAssignment.missionId, title: mission.title, startsAt: mission.startsAt, role: slot.roleId }).from(slotAssignment).innerJoin(mission, eq(mission.id, slotAssignment.missionId)).innerJoin(slot, eq(slot.id, slotAssignment.slotId)).where(eq(slotAssignment.memberId, memberId));
  const drills = await db.select({ missionId: drillAbsenceRequest.missionId, title: mission.title, startsAt: mission.startsAt, status: drillAbsenceRequest.status, reason: drillAbsenceRequest.reason }).from(drillAbsenceRequest).innerJoin(mission, eq(mission.id, drillAbsenceRequest.missionId)).where(eq(drillAbsenceRequest.memberId, memberId));
  const byMission = /* @__PURE__ */ new Map();
  const at = (id, title, startsAt) => {
    var _a2;
    return (_a2 = byMission.get(id)) != null ? _a2 : byMission.set(id, { title, startsAt, bits: [] }).get(id);
  };
  for (const x of mine) at(x.id, x.title, x.startsAt).bits.push(`R\xFCckmeldung: ${(_d = SIGNUP_LABEL[x.status]) != null ? _d : x.status}${x.comment ? ` \xB7 Kommentar: ${x.comment}` : ""}`);
  for (const x of slots) at(x.missionId, x.title, x.startsAt).bits.push(`Slot: ${(_e = roles.get(x.role)) != null ? _e : "\u2014"}`);
  for (const x of drills) at(x.missionId, x.title, x.startsAt).bits.push(`Man\xF6ver-Abmeldung: ${label(x.status)}${x.reason ? ` \xB7 ${x.reason}` : ""}`);
  add("Kommende Missionen", [...byMission.values()].sort((a, b) => +a.startsAt - +b.startsAt).map((x) => [`${dd(x.startsAt)} \xB7 ${x.title}`, x.bits.join(" \xB7 ")]));
  const plans = await db.select().from(promotionPlan).where(eq(promotionPlan.memberId, memberId));
  const reqs = await db.select().from(promotionRequest).where(eq(promotionRequest.memberId, memberId));
  const reqBy = await names(reqs.map((r) => r.proposedById));
  add("Bef\xF6rderungen (vorgemerkt / vorgeschlagen)", [
    ...plans.map((q) => {
      var _a2;
      return [`Vorgemerkt ${ts(q.createdAt)}`, `${(_a2 = ranks.get(q.toRankId)) != null ? _a2 : "\u2014"} \xB7 ${label(q.status)}${q.reason ? ` \xB7 ${q.reason}` : ""}`];
    }),
    ...reqs.map((q) => {
      var _a2, _b2, _c2, _d2, _e2;
      return [`Vorschlag ${ts(q.proposedAt)}`, `${(_b2 = ranks.get((_a2 = q.fromRankId) != null ? _a2 : 0)) != null ? _b2 : "\u2014"} \u2192 ${(_c2 = ranks.get(q.toRankId)) != null ? _c2 : "\u2014"} \xB7 ${label(q.status)} \xB7 von ${(_e2 = reqBy.get((_d2 = q.proposedById) != null ? _d2 : 0)) != null ? _e2 : "\u2014"}`];
    })
  ]);
  const [onb] = await db.select().from(onboarding).where(eq(onboarding.memberId, memberId));
  if (onb) {
    const steps = await db.select({ text: onboardingStep.text, doneOn: onboardingProgress.doneOn, by: onboardingProgress.doneById }).from(onboardingProgress).innerJoin(onboardingStep, eq(onboardingStep.id, onboardingProgress.stepId)).where(eq(onboardingProgress.memberId, memberId));
    const by = await names([onb.startedById, ...steps.map((x) => x.by)]);
    add("Aufnahme (Anw\xE4rter)", [
      ["Aufgenommen", `${dd(onb.startedOn)} durch ${(_g = by.get((_f = onb.startedById) != null ? _f : 0)) != null ? _g : "\u2014"}${onb.completedAt ? ` \xB7 \xFCbernommen ${ts(onb.completedAt)}` : ""}`],
      ...onb.discordName ? [["Discord-Name bei der Aufnahme", onb.discordName]] : [],
      ...onb.recruitedBy ? [["Geworben von", onb.recruitedBy]] : [],
      ...steps.map((x) => {
        var _a2, _b2;
        return [x.text, `erledigt ${dd(x.doneOn)} \xB7 ${(_b2 = by.get((_a2 = x.by) != null ? _a2 : 0)) != null ? _b2 : "\u2014"}`];
      })
    ]);
  }
  const dels = await db.select().from(deletionRequest).where(eq(deletionRequest.memberId, memberId)).orderBy(desc(deletionRequest.requestedAt));
  add("Datenschutz-Auftr\xE4ge", dels.map((r) => [`L\xF6schauftrag ${ts(r.requestedAt)}`, `${label(r.status)}${r.doneAt ? ` \xB7 ${ts(r.doneAt)}` : ""}`]));
  const [set] = await db.select().from(accountSetting).where(eq(accountSetting.memberId, memberId));
  const onOff = (b) => (b != null ? b : true) ? "an" : "aus";
  add("Einstellungen", [
    ["Benachrichtigungen", `Neue Missionen: ${onOff(set == null ? void 0 : set.notifyMissions)}, Mein Slot: ${onOff(set == null ? void 0 : set.notifySlot)}, Feedback: ${onOff(set == null ? void 0 : set.notifyFeedback)}, Bef\xF6rderung & Akte: ${onOff(set == null ? void 0 : set.notifyPromotion)}`],
    ["Akzentfarbe", (_h = set == null ? void 0 : set.accent) != null ? _h : "blue"],
    ["Slotliste", (set == null ? void 0 : set.slotView) === "list" ? "Liste" : "Kacheln"],
    ["Modset-Auswahl", "nur in deinem Browser gespeichert, nicht auf dem Server"]
  ]);
  return { name: m.callsign, at: ts(now), sections, total: sections.reduce((a, x) => a + x.count, 0) };
}
async function openDeletionRequest(db, memberId) {
  const [r] = await db.select().from(deletionRequest).where(and(eq(deletionRequest.memberId, memberId), eq(deletionRequest.status, "open")));
  return r != null ? r : null;
}
async function myDeletionState(db, memberId, now = /* @__PURE__ */ new Date()) {
  const r = await openDeletionRequest(db, memberId);
  if (!r) return null;
  const on = berlinDate(r.requestedAt);
  const days = Math.max(0, Math.floor((now.getTime() - r.requestedAt.getTime()) / 864e5));
  return { id: r.id, at: dd(r.requestedAt), days: days === 1 ? "1 Tag offen" : `${days} Tage offen`, due: dd(deletionDueOn(on)) };
}
async function recordNote(db, memberId, text, now) {
  await db.insert(recordEntry).values({ memberId, date: berlinDate(now), kind: "SONSTIGES", text, byId: memberId });
}
async function requestDeletion(db, memberId, now = /* @__PURE__ */ new Date()) {
  return db.transaction(async (tx) => {
    const [m] = await tx.select({ id: member.id }).from(member).where(eq(member.id, memberId)).for("update");
    if (!m) throw new ServiceError("Mitglied nicht gefunden.", 404);
    if (await openDeletionRequest(tx, memberId)) throw new ServiceError("Es gibt schon einen offenen L\xF6schauftrag.", 409);
    await tx.insert(deletionRequest).values({ memberId, requestedAt: now, status: "open" });
    await recordNote(tx, memberId, "L\xF6schung der Daten beantragt (DSGVO)", now);
  });
}
async function withdrawDeletion(db, memberId, now = /* @__PURE__ */ new Date()) {
  return db.transaction(async (tx) => {
    const r = await openDeletionRequest(tx, memberId);
    if (!r) throw new ServiceError("Es gibt keinen offenen L\xF6schauftrag.", 404);
    await tx.update(deletionRequest).set({ status: "withdrawn", doneAt: now }).where(eq(deletionRequest.id, r.id));
    await recordNote(tx, memberId, "L\xF6schauftrag zur\xFCckgezogen", now);
  });
}
async function deletionOverview(db, now = /* @__PURE__ */ new Date()) {
  const open = await db.select({ id: deletionRequest.id, memberId: deletionRequest.memberId, at: deletionRequest.requestedAt, name: member.callsign, dischargedOn: member.dischargedOn }).from(deletionRequest).innerJoin(member, eq(member.id, deletionRequest.memberId)).where(eq(deletionRequest.status, "open")).orderBy(asc(deletionRequest.requestedAt));
  const today = berlinDate(now);
  const log = await db.select({ at: deletionLog.at, alias: deletionLog.alias, by: member.callsign, replaced: deletionLog.replacedTexts, requestedAt: deletionRequest.requestedAt }).from(deletionLog).leftJoin(member, eq(member.id, deletionLog.byId)).leftJoin(deletionRequest, eq(deletionRequest.id, deletionLog.requestId)).orderBy(desc(deletionLog.at), desc(deletionLog.id)).limit(20);
  return {
    open: open.map((r) => {
      const days = Math.max(0, Math.floor((now.getTime() - r.at.getTime()) / 864e5));
      const due = deletionDueOn(berlinDate(r.at));
      return {
        id: r.id,
        memberId: r.memberId,
        name: r.name,
        discharged: !!r.dischargedOn,
        at: dd(r.at),
        days: days === 1 ? "1 Tag offen" : `${days} Tage offen`,
        due: `Frist bis ${dd(due)}`,
        overdue: due < today,
        soon: days > 21
      };
    }),
    log: log.map((l) => {
      var _a;
      return {
        at: dd(l.at),
        alias: l.alias,
        requested: l.requestedAt ? dd(l.requestedAt) : null,
        by: (_a = l.by) != null ? _a : "automatisch (12 Monate nach dem Austritt)",
        replaced: l.replaced
      };
    })
  };
}
const TEXT_FIELDS = [
  { table: recordEntry, cols: ["text", "comment", "byName"], where: "Dienstakte" },
  { table: recordFix, cols: ["text"], where: "Korrekturprotokoll der Akte" },
  { table: note, cols: ["text"], where: "Interne Notizen" },
  { table: personFeedback, cols: ["text"], where: "Feedback an Personen" },
  { table: missionFeedback, cols: ["bestReason", "worstReason", "commentGood", "commentChange", "commentOther"], where: "Missionsfeedback" },
  { table: absence, cols: ["reason", "roleLabel"], where: "Fehlen" },
  { table: member, cols: ["dischargeReason"], where: "Entlassungen" },
  { table: onboarding, cols: ["recruitedBy"], where: "Aufnahme" },
  { table: leave, cols: ["reason"], where: "Urlaub" },
  { table: missionRejection, cols: ["reason"], where: "Genehmigungen" },
  { table: signup, cols: ["comment"], where: "R\xFCckmeldungen" },
  { table: slotLog, cols: ["label"], where: "Slot-Protokoll" },
  { table: drillAbsenceRequest, cols: ["reason", "decisionReason"], where: "Man\xF6ver-Abmeldungen" },
  { table: missionLog, cols: ["text"], where: "Missionsverlauf" },
  { table: missionLog, cols: ["items"], where: "Missionsverlauf", json: true },
  { table: briefing, cols: ["data"], where: "Briefing", json: true },
  { table: slotGroup, cols: ["note"], where: "Slotlisten" },
  { table: slotSquad, cols: ["note"], where: "Slotlisten" },
  { table: slot, cols: ["note"], where: "Slotlisten" },
  { table: operation, cols: ["builderName"], where: "Vergangene Events" },
  { table: operationSignup, cols: ["comment", "displayName"], where: "R\xFCckmeldungen (Historie)" },
  { table: operationZeus, cols: ["displayName"], where: "Vergangene Events" },
  { table: aar, cols: ["summary"], where: "AAR" },
  { table: aar, cols: ["notes"], where: "AAR", json: true },
  { table: aarTimeline, cols: ["text"], where: "AAR-Zeitleiste" },
  { table: aarSlot, cols: ["displayName", "fromDisplayName"], where: "AAR-Besetzung" },
  { table: participation, cols: ["displayName"], where: "Teilnahmen" },
  { table: trainingBooking, cols: ["trainerName"], where: "Ausbildungen" },
  { table: specialTime, cols: ["reason"], where: "Besondere Zeiten" },
  { table: eventEdit, cols: ["text"], where: "\xC4nderungsprotokoll" },
  { table: promotionRequest, cols: ["reason", "decisionReason"], where: "Bef\xF6rderungen" },
  { table: promotionPlan, cols: ["reason"], where: "Bef\xF6rderungen" },
  { table: offenseRecord, cols: ["reason", "byName"], where: "Sanktionen" },
  { table: sanctionManual, cols: ["reason"], where: "Sanktionen" },
  { table: grantLog, cols: ["text"], where: "Berechtigungen" },
  { table: grantLog, cols: ["data"], where: "Berechtigungen", json: true },
  { table: auditLog, cols: ["data"], where: "\xC4nderungsprotokoll", json: true }
];
const likeEscape = (v) => `%${v.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
async function candidates(db, f, name) {
  const t = f.table;
  const conds = f.cols.map((c) => {
    const col = t[c];
    return f.json ? sql`CAST(${col} AS CHAR) LIKE ${likeEscape(name)}` : sql`${col} LIKE ${likeEscape(name)}`;
  });
  return await db.select().from(f.table).where(or(...conds));
}
async function textMentions(db, name, limit = 60) {
  var _a;
  const out = [];
  let total = 0;
  for (const f of TEXT_FIELDS) {
    for (const row of await candidates(db, f, name)) {
      for (const c of f.cols) {
        const v = row[c];
        const texts = f.json ? collectStrings(v) : typeof v === "string" ? [v] : [];
        for (const text of texts) {
          if (!mentionsName(text, name)) continue;
          total++;
          if (out.length < limit) out.push({ where: f.where, snip: (_a = snippetAround(text, name)) != null ? _a : text });
        }
      }
    }
  }
  return { total, list: out };
}
function collectStrings(v) {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(collectStrings);
  if (v && typeof v === "object") return Object.values(v).flatMap(collectStrings);
  return [];
}
async function replaceMentions(db, name, alias) {
  var _a, _b;
  let total = 0;
  for (const f of TEXT_FIELDS) {
    const cfg = getTableConfig(f.table);
    const pkCols = (_b = (_a = cfg.primaryKeys[0]) == null ? void 0 : _a.columns) != null ? _b : cfg.columns.filter((c) => c.primary);
    const t = f.table;
    const keyOf = (col) => Object.keys(t).find((k) => {
      var _a2;
      return ((_a2 = t[k]) == null ? void 0 : _a2.name) === col.name;
    });
    for (const row of await candidates(db, f, name)) {
      const set = {};
      for (const c of f.cols) {
        const v = row[c];
        if (f.json) {
          const r = replaceNameDeep(v, name, alias);
          if (r.count) {
            set[c] = r.value;
            total += r.count;
          }
        } else if (typeof v === "string") {
          const r = replaceName(v, name, alias);
          if (r.count) {
            set[c] = r.text;
            total += r.count;
          }
        }
      }
      if (!Object.keys(set).length) continue;
      const where = and(...pkCols.map((pc) => eq(t[keyOf(pc)], row[keyOf(pc)])));
      await db.update(f.table).set(set).where(where);
    }
  }
  return total;
}
async function purgeMember(tx, memberId, alias) {
  const [m] = await tx.select({ id: member.id, callsign: member.callsign, isSuperuser: member.isSuperuser }).from(member).where(eq(member.id, memberId)).for("update");
  if (!m) throw new ServiceError("Mitglied nicht gefunden.", 404);
  if (m.isSuperuser) {
    const [o] = await tx.select({ id: member.id }).from(member).where(and(eq(member.isSuperuser, true), sql`${member.id} <> ${memberId}`)).limit(1);
    if (!o) throw new ServiceError("Der letzte Superuser kann nicht gel\xF6scht werden. Erst einen weiteren Superuser ernennen.", 409);
  }
  await tx.update(aarSlot).set({ displayName: alias }).where(eq(aarSlot.memberId, memberId));
  await tx.update(participation).set({ displayName: alias }).where(eq(participation.memberId, memberId));
  await tx.update(operationSignup).set({ displayName: alias }).where(eq(operationSignup.memberId, memberId));
  await tx.update(operationZeus).set({ displayName: alias }).where(eq(operationZeus.memberId, memberId));
  await tx.update(operation).set({ builderName: alias }).where(eq(operation.builderId, memberId));
  await tx.update(trainingBooking).set({ trainerName: alias }).where(eq(trainingBooking.trainerId, memberId));
  await tx.update(recordEntry).set({ byName: alias }).where(eq(recordEntry.byId, memberId));
  await tx.update(offenseRecord).set({ byName: alias }).where(eq(offenseRecord.byId, memberId));
  const replaced = await replaceMentions(tx, m.callsign, alias);
  const discordIds = (await tx.select({ id: externalIdentity.externalId }).from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "discord")))).map((r) => r.id);
  if (discordIds.length) {
    await tx.delete(session).where(inArray(session.discordId, discordIds));
    await tx.delete(discordClaim).where(inArray(discordClaim.discordId, discordIds));
    await tx.delete(discordAccount).where(inArray(discordAccount.discordId, discordIds));
  }
  await tx.delete(permissionGrant).where(eq(permissionGrant.memberId, memberId));
  await tx.delete(member).where(eq(member.id, memberId));
  return { replaced };
}
async function executeDeletion(db, actor, requestId, now = /* @__PURE__ */ new Date()) {
  if (!actor.isSuperuser) throw new ServiceError("Nur Superuser f\xFChren L\xF6schungen durch.", 403);
  return db.transaction(async (tx) => {
    const [r] = await tx.select().from(deletionRequest).where(eq(deletionRequest.id, requestId)).for("update");
    if (!r || r.status !== "open" || !r.memberId) throw new ServiceError("Dieser L\xF6schauftrag ist nicht mehr offen.", 409);
    const n = (await tx.select({ id: deletionLog.id }).from(deletionLog).where(sql`${deletionLog.alias} LIKE 'Gelöschtes Mitglied #%'`)).length + 1;
    const alias = deletedAlias(n);
    await tx.update(deletionRequest).set({ status: "done", doneAt: now, doneById: actor.id === r.memberId ? null : actor.id }).where(eq(deletionRequest.id, r.id));
    const { replaced } = await purgeMember(tx, r.memberId, alias);
    await tx.insert(deletionLog).values({ at: now, byId: actor.id === r.memberId ? null : actor.id, alias, requestId: r.id, replacedTexts: Math.min(replaced, 65535) });
    return { alias, replaced };
  });
}
async function purgeFormerMembers(db, now = /* @__PURE__ */ new Date(), scope) {
  const today = berlinDate(now);
  const due = (await db.select({ id: member.id, on: member.dischargedOn }).from(member).where(and(isNotNull(member.dischargedOn), void 0))).filter((m) => m.on && formerMemberPurgeOn(m.on) <= today);
  const done = [];
  for (const m of due) {
    try {
      const r = await db.transaction(async (tx) => {
        const res = await purgeMember(tx, m.id, FORMER_MEMBER_ALIAS);
        await tx.insert(deletionLog).values({ at: now, byId: null, alias: FORMER_MEMBER_ALIAS, requestId: null, replacedTexts: Math.min(res.replaced, 65535) });
        return res;
      });
      done.push({ alias: FORMER_MEMBER_ALIAS, replaced: r.replaced });
    } catch (e) {
      console.error(`[privacy:retention] L\xF6schung von Mitglied ${m.id} fehlgeschlagen:`, e instanceof Error ? e.message : e);
    }
  }
  return done.length;
}
async function purgeIpAddresses(db, now = /* @__PURE__ */ new Date(), scope) {
  const cutoff = ipCutoff(now);
  const inLog = void 0;
  const inSession = void 0;
  const [a] = await db.update(loginLog).set({ ip: null }).where(and(isNotNull(loginLog.ip), lt(loginLog.at, cutoff), inLog));
  const [b] = await db.delete(session).where(and(or(lte(session.expiresAt, now), isNotNull(session.revokedAt)), inSession));
  const [c] = await db.update(session).set({ ip: "" }).where(and(sql`${session.ip} <> ''`, lt(session.createdAt, cutoff), inSession));
  return { loginIps: a.affectedRows, sessions: b.affectedRows, sessionIps: c.affectedRows };
}

export { purgeIpAddresses as a, purgeFormerMembers as b, deletionOverview as d, executeDeletion as e, myDeletionState as m, privacyReport as p, requestDeletion as r, textMentions as t, withdrawDeletion as w };
//# sourceMappingURL=privacy.mjs.map
