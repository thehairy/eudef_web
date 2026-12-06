import { j as berlinDate, f as fromBerlin, t as toBerlin, p as parseIsoDate, E as loadMemberCard, K as loadPermissions } from './auth.mjs';
import { S as ServiceError } from './member-admin.mjs';
import { aQ as interviewAvailability, aR as interviewBlock, aS as interviewRequest, aT as interviewOption, m as member, t as externalIdentity, aO as outbox } from './db.mjs';
import { eq, asc, and, gt, or, inArray, desc, lt, isNull, isNotNull } from 'drizzle-orm';

const INTERVIEW_SLOT_MINUTES = 30;
const INTERVIEW_HORIZON_DAYS = 14;
const INTERVIEW_LEAD_HOURS = 12;
const INTERVIEW_MAX_OPTIONS = 8;
const INTERVIEW_STEP_MINUTES = 15;
const INTERVIEW_MAX_WINDOWS = 21;
const WEEKDAYS = [
  { day: 1, short: "Mo", name: "Montag" },
  { day: 2, short: "Di", name: "Dienstag" },
  { day: 3, short: "Mi", name: "Mittwoch" },
  { day: 4, short: "Do", name: "Donnerstag" },
  { day: 5, short: "Fr", name: "Freitag" },
  { day: 6, short: "Sa", name: "Samstag" },
  { day: 7, short: "So", name: "Sonntag" }
];
function formatMinute(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}
function availabilityIssues(windows) {
  var _a, _b, _c, _d;
  const issues = [];
  if (windows.length > INTERVIEW_MAX_WINDOWS) issues.push(`H\xF6chstens ${INTERVIEW_MAX_WINDOWS} Zeitfenster.`);
  for (const w of windows) {
    const label = `${(_b = (_a = WEEKDAYS[w.weekday - 1]) == null ? void 0 : _a.short) != null ? _b : "?"} ${formatMinute(w.startMinute)}\u2013${formatMinute(w.endMinute)}`;
    if (!Number.isInteger(w.weekday) || w.weekday < 1 || w.weekday > 7) issues.push(`Ung\xFCltiger Wochentag (${label}).`);
    else if (w.startMinute % INTERVIEW_STEP_MINUTES || w.endMinute % INTERVIEW_STEP_MINUTES) issues.push(`${label}: Zeiten bitte auf die Viertelstunde.`);
    else if (w.startMinute < 0 || w.endMinute > 1440 || w.endMinute - w.startMinute < INTERVIEW_SLOT_MINUTES) issues.push(`${label}: Ein Fenster muss mindestens ${INTERVIEW_SLOT_MINUTES} Minuten lang sein.`);
  }
  const sorted = [...windows].sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute);
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1];
    const b = sorted[i];
    if (a.weekday === b.weekday && b.startMinute < a.endMinute) {
      issues.push(`${(_d = (_c = WEEKDAYS[a.weekday - 1]) == null ? void 0 : _c.name) != null ? _d : "?"}: Zeitfenster \xFCberschneiden sich.`);
    }
  }
  return [...new Set(issues)];
}
function addDays(iso, days) {
  const d = parseIsoDate(iso);
  const dt = new Date(Date.UTC(d.year, d.month - 1, d.day + days));
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1, day: dt.getUTCDate() };
}
function isoWeekday(d) {
  const wd = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
  return wd === 0 ? 7 : wd;
}
function interviewerSlots(iv, now) {
  const earliest = now.getTime() + INTERVIEW_LEAD_HOURS * 36e5;
  const latest = now.getTime() + INTERVIEW_HORIZON_DAYS * 864e5;
  const blocked = new Set(iv.blockedDays);
  const today = berlinDate(now);
  const out = [];
  for (let i = 0; i <= INTERVIEW_HORIZON_DAYS; i++) {
    const day = addDays(today, i);
    const iso = `${day.year}-${String(day.month).padStart(2, "0")}-${String(day.day).padStart(2, "0")}`;
    if (blocked.has(iso)) continue;
    const wd = isoWeekday(day);
    for (const w of iv.windows) {
      if (w.weekday !== wd) continue;
      for (let m = w.startMinute; m + INTERVIEW_SLOT_MINUTES <= w.endMinute; m += INTERVIEW_SLOT_MINUTES) {
        const at = fromBerlin({ ...day, hour: Math.floor(m / 60), minute: m % 60 });
        const local = toBerlin(at);
        if (local.hour * 60 + local.minute !== m) continue;
        const t = at.getTime();
        if (t >= earliest && t <= latest) out.push(at);
      }
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime());
}
function overlaps(a, b) {
  return Math.abs(a.getTime() - b.getTime()) < INTERVIEW_SLOT_MINUTES * 6e4;
}
function isBusy(iv, at) {
  return iv.busy.some((b) => overlaps(b, at));
}
function isAvailable(iv, at, now) {
  return !isBusy(iv, at) && interviewerSlots(iv, now).some((s) => s.getTime() === at.getTime());
}
function openInterviewSlots(interviewers, now) {
  var _a;
  const free = /* @__PURE__ */ new Map();
  for (const iv of interviewers) {
    for (const at of interviewerSlots(iv, now)) {
      if (isBusy(iv, at)) continue;
      free.set(at.getTime(), ((_a = free.get(at.getTime())) != null ? _a : 0) + 1);
    }
  }
  return [...free.entries()].sort((a, b) => a[0] - b[0]).map(([t, n]) => ({ at: new Date(t), free: n }));
}
function interviewOptionsIssue(options, open) {
  if (options.length === 0) return "Bitte w\xE4hle mindestens einen Termin.";
  if (options.length > INTERVIEW_MAX_OPTIONS) return `Bitte w\xE4hle h\xF6chstens ${INTERVIEW_MAX_OPTIONS} Termine.`;
  const ok = new Set(open.map((o) => o.at.getTime()));
  if (options.some((o) => !ok.has(o.getTime()))) return "Mindestens ein gew\xE4hlter Termin ist nicht mehr frei. Bitte w\xE4hle neu.";
  return null;
}

const SCHEDULED_GRACE_MS = 2 * 36e5;
const CLOSED_VISIBLE_MS = 14 * 864e5;
const INTERVIEW_RETENTION_DAYS = 90;
const whenFmt = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const interviewWhen = (d) => `${whenFmt.format(d)} Uhr`;
async function hasOnboardRight(db, memberId) {
  const card = await loadMemberCard(db, memberId);
  if (!card || card.dischargedOn) return false;
  return (await loadPermissions(db, card)).includes("member.onboard");
}
async function loadInterviewers(db, now) {
  const windows = await db.select().from(interviewAvailability).orderBy(asc(interviewAvailability.weekday), asc(interviewAvailability.startMinute));
  const ids = [...new Set(windows.map((w) => w.memberId))];
  if (!ids.length) return [];
  const eligible = [];
  for (const id of ids) if (await hasOnboardRight(db, id)) eligible.push(id);
  if (!eligible.length) return [];
  const blocks = await db.select().from(interviewBlock).where(and(inArray(interviewBlock.memberId, eligible), gt(interviewBlock.day, berlinDate(new Date(now.getTime() - 864e5)))));
  const busy = await db.select({ id: interviewRequest.interviewerId, at: interviewRequest.scheduledAt }).from(interviewRequest).where(and(eq(interviewRequest.status, "scheduled"), inArray(interviewRequest.interviewerId, eligible), gt(interviewRequest.scheduledAt, new Date(now.getTime() - SCHEDULED_GRACE_MS))));
  return eligible.map((id) => ({
    id,
    windows: windows.filter((w) => w.memberId === id).map((w) => ({ weekday: w.weekday, startMinute: w.startMinute, endMinute: w.endMinute })),
    blockedDays: blocks.filter((b) => b.memberId === id).map((b) => b.day),
    busy: busy.filter((b) => b.id === id && b.at).map((b) => b.at)
  }));
}
async function myAvailability(db, memberId, now = /* @__PURE__ */ new Date()) {
  const windows = await db.select({ weekday: interviewAvailability.weekday, startMinute: interviewAvailability.startMinute, endMinute: interviewAvailability.endMinute }).from(interviewAvailability).where(eq(interviewAvailability.memberId, memberId)).orderBy(asc(interviewAvailability.weekday), asc(interviewAvailability.startMinute));
  const blocked = await db.select({ day: interviewBlock.day }).from(interviewBlock).where(and(eq(interviewBlock.memberId, memberId), gt(interviewBlock.day, berlinDate(new Date(now.getTime() - 864e5))))).orderBy(asc(interviewBlock.day));
  return { windows, blockedDays: blocked.map((b) => b.day) };
}
async function saveAvailability(db, memberId, input, now = /* @__PURE__ */ new Date()) {
  const issues = availabilityIssues(input.windows);
  if (issues.length) throw new ServiceError(issues.join(" "));
  const today = berlinDate(now);
  const days = [...new Set(input.blockedDays)].filter((d) => parseIsoDate(d) && d >= today);
  if (days.length > 120) throw new ServiceError("H\xF6chstens 120 gesperrte Tage.");
  await db.transaction(async (tx) => {
    await tx.delete(interviewAvailability).where(eq(interviewAvailability.memberId, memberId));
    if (input.windows.length) await tx.insert(interviewAvailability).values(input.windows.map((w) => ({ memberId, ...w })));
    await tx.delete(interviewBlock).where(eq(interviewBlock.memberId, memberId));
    if (days.length) await tx.insert(interviewBlock).values(days.map((day) => ({ memberId, day })));
  });
}
async function optionsOf(db, ids) {
  var _a;
  const out = /* @__PURE__ */ new Map();
  if (!ids.length) return out;
  const rows = await db.select().from(interviewOption).where(inArray(interviewOption.requestId, ids)).orderBy(asc(interviewOption.startsAt));
  for (const r of rows) ((_a = out.get(r.requestId)) != null ? _a : out.set(r.requestId, []).get(r.requestId)).push(r.startsAt);
  return out;
}
function isActive(r, options, now) {
  if (r.status === "open") return options.some((o) => o > now);
  if (r.status === "scheduled") return !!r.scheduledAt && r.scheduledAt.getTime() > now.getTime() - SCHEDULED_GRACE_MS;
  return false;
}
async function activeRequest(db, discordId, now) {
  var _a;
  const rows = await db.select().from(interviewRequest).where(and(eq(interviewRequest.discordId, discordId), inArray(interviewRequest.status, ["open", "scheduled"]))).orderBy(desc(interviewRequest.id));
  const opts = await optionsOf(db, rows.map((r) => r.id));
  return (_a = rows.find((r) => {
    var _a2;
    return isActive(r, (_a2 = opts.get(r.id)) != null ? _a2 : [], now);
  })) != null ? _a : null;
}
async function callsigns(db, ids) {
  const list = [...new Set(ids.filter((x) => x != null))];
  if (!list.length) return /* @__PURE__ */ new Map();
  const rows = await db.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, list));
  return new Map(rows.map((r) => [r.id, r.callsign]));
}
async function aktenByDiscord(db, discordIds) {
  const list = [...new Set(discordIds)];
  if (!list.length) return /* @__PURE__ */ new Map();
  const rows = await db.select({ discordId: externalIdentity.externalId, memberId: externalIdentity.memberId }).from(externalIdentity).where(and(eq(externalIdentity.provider, "discord"), inArray(externalIdentity.externalId, list)));
  return new Map(rows.map((r) => [r.discordId, r.memberId]));
}
async function candidateView(db, discordId, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d;
  const [latest] = await db.select().from(interviewRequest).where(eq(interviewRequest.discordId, discordId)).orderBy(desc(interviewRequest.id)).limit(1);
  const opts = latest ? await optionsOf(db, [latest.id]) : /* @__PURE__ */ new Map();
  const options = latest ? (_a = opts.get(latest.id)) != null ? _a : [] : [];
  const active = latest ? isActive(latest, options, now) : false;
  const recent = latest && (active || now.getTime() - latest.updatedAt.getTime() < CLOSED_VISIBLE_MS);
  const names = latest ? await callsigns(db, [latest.interviewerId]) : /* @__PURE__ */ new Map();
  const request = latest && recent ? {
    id: latest.id,
    status: latest.status === "open" && !active ? "expired" : latest.status,
    active,
    options: options.map((o) => o.toISOString()),
    note: latest.note,
    scheduledAt: (_c = (_b = latest.scheduledAt) == null ? void 0 : _b.toISOString()) != null ? _c : null,
    interviewer: latest.interviewerId ? (_d = names.get(latest.interviewerId)) != null ? _d : null : null,
    reason: latest.reason,
    byCandidate: latest.closedByCandidate
  } : null;
  const slots = active ? [] : openInterviewSlots(await loadInterviewers(db, now), now);
  return { request, slots: slots.map((x) => ({ at: x.at.toISOString(), free: x.free })), slotMinutes: INTERVIEW_SLOT_MINUTES };
}
async function requestInterview(db, who, input, now = /* @__PURE__ */ new Date()) {
  if (await activeRequest(db, who.discordId, now)) throw new ServiceError("Du hast schon eine offene Anfrage oder einen Termin.", 409);
  const options = [...new Set(input.options)].map((o) => new Date(o)).filter((d) => !Number.isNaN(d.getTime()));
  const open = openInterviewSlots(await loadInterviewers(db, now), now);
  const issue = interviewOptionsIssue(options, open);
  if (issue) throw new ServiceError(issue, 409);
  return db.transaction(async (tx) => {
    const [res] = await tx.insert(interviewRequest).values({
      discordId: who.discordId,
      discordName: who.discordName.slice(0, 128),
      note: input.note.trim().slice(0, 500),
      createdAt: now,
      updatedAt: now
    });
    await tx.insert(interviewOption).values(options.map((startsAt) => ({ requestId: res.insertId, startsAt })));
    return res.insertId;
  });
}
async function cancelByCandidate(db, discordId, reason, now = /* @__PURE__ */ new Date()) {
  const r = await activeRequest(db, discordId, now);
  if (!r) throw new ServiceError("Es gibt keine offene Anfrage.", 404);
  await db.update(interviewRequest).set({ status: "cancelled", closedByCandidate: true, closedById: null, reason: reason.trim().slice(0, 500), updatedAt: now }).where(eq(interviewRequest.id, r.id));
  if (r.status === "scheduled" && r.interviewerId && r.scheduledAt) {
    const ext = await discordIdOf(db, r.interviewerId);
    if (ext) {
      await enqueueDm(db, ext, `Der Gespr\xE4chstermin mit ${r.discordName} am ${interviewWhen(r.scheduledAt)} wurde vom Anw\xE4rter abgesagt.${reason.trim() ? ` Grund: ${reason.trim()}` : ""}`, now);
    }
  }
}
async function interviewerView(db, viewerId, now = /* @__PURE__ */ new Date()) {
  var _a;
  const interviewers = await loadInterviewers(db, now);
  const me = (_a = interviewers.find((i) => i.id === viewerId)) != null ? _a : { windows: [], blockedDays: [], busy: [] };
  if (!interviewers.some((i) => i.id === viewerId)) {
    const busy = await db.select({ at: interviewRequest.scheduledAt }).from(interviewRequest).where(and(eq(interviewRequest.status, "scheduled"), eq(interviewRequest.interviewerId, viewerId), gt(interviewRequest.scheduledAt, now)));
    me.busy = busy.map((b) => b.at).filter(Boolean);
  }
  const rows = await db.select().from(interviewRequest).where(or(
    inArray(interviewRequest.status, ["open", "scheduled"]),
    gt(interviewRequest.updatedAt, new Date(now.getTime() - CLOSED_VISIBLE_MS))
  )).orderBy(asc(interviewRequest.createdAt));
  const opts = await optionsOf(db, rows.map((r) => r.id));
  const names = await callsigns(db, rows.flatMap((r) => [r.interviewerId, r.closedById]));
  const open = rows.filter((r) => {
    var _a2;
    return r.status === "open" && isActive(r, (_a2 = opts.get(r.id)) != null ? _a2 : [], now);
  }).map((r) => {
    var _a2;
    return {
      id: r.id,
      name: r.discordName,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
      options: ((_a2 = opts.get(r.id)) != null ? _a2 : []).filter((o) => o > now).map((o) => ({
        at: o.toISOString(),
        /** Ich bin laut Anwesenheit da und frei */
        mine: isAvailable(me, o, now),
        /** Ich habe da schon einen Termin */
        busy: isBusy(me, o),
        /** So viele Prüfer sind da frei */
        free: interviewers.filter((i) => isAvailable(i, o, now)).length
      }))
    };
  });
  const scheduledRows = rows.filter((r) => r.status === "scheduled" && isActive(r, [], now));
  const akten = await aktenByDiscord(db, scheduledRows.map((r) => r.discordId));
  const scheduled = scheduledRows.sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime()).map((r) => {
    var _a2, _b;
    return {
      id: r.id,
      name: r.discordName,
      note: r.note,
      at: r.scheduledAt.toISOString(),
      interviewer: r.interviewerId ? (_a2 = names.get(r.interviewerId)) != null ? _a2 : "\u2014" : "\u2014",
      mine: r.interviewerId === viewerId,
      /** Discord-ID des Anwärters, um beim Techcheck die Akte anzulegen */
      discordId: r.discordId,
      /** Akte, die schon mit diesem Discord-Konto verknüpft ist (für den Techcheck) */
      memberId: (_b = akten.get(r.discordId)) != null ? _b : null
    };
  });
  const closed = rows.filter((r) => r.status === "declined" || r.status === "cancelled").filter((r) => now.getTime() - r.updatedAt.getTime() < CLOSED_VISIBLE_MS).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).map((r) => {
    var _a2;
    return {
      id: r.id,
      name: r.discordName,
      status: r.status,
      at: r.updatedAt.toISOString(),
      by: r.closedByCandidate ? "Anw\xE4rter" : r.closedById ? (_a2 = names.get(r.closedById)) != null ? _a2 : "\u2014" : "\u2014",
      reason: r.reason
    };
  });
  return { open, scheduled, closed, slotMinutes: INTERVIEW_SLOT_MINUTES };
}
async function openInterviewCount(db, now = /* @__PURE__ */ new Date()) {
  const rows = await db.select({ id: interviewRequest.id }).from(interviewRequest).innerJoin(interviewOption, eq(interviewOption.requestId, interviewRequest.id)).where(and(eq(interviewRequest.status, "open"), gt(interviewOption.startsAt, now)));
  return new Set(rows.map((r) => r.id)).size;
}
async function loadRequest(db, id) {
  const [r] = await db.select().from(interviewRequest).where(eq(interviewRequest.id, id)).limit(1);
  if (!r) throw new ServiceError("Diese Anfrage gibt es nicht.", 404);
  return r;
}
async function scheduleInterview(db, actor, requestId, atIso, now = /* @__PURE__ */ new Date()) {
  var _a;
  const r = await loadRequest(db, requestId);
  if (r.status !== "open") throw new ServiceError("Die Anfrage ist nicht mehr offen.", 409);
  const at = new Date(atIso);
  const options = (_a = (await optionsOf(db, [r.id])).get(r.id)) != null ? _a : [];
  if (!options.some((o) => o.getTime() === at.getTime())) throw new ServiceError("Das ist keiner der Wunschtermine.");
  if (at <= now) throw new ServiceError("Der Termin liegt in der Vergangenheit.", 409);
  const mine = await db.select({ at: interviewRequest.scheduledAt }).from(interviewRequest).where(and(eq(interviewRequest.status, "scheduled"), eq(interviewRequest.interviewerId, actor.id), isNotNull(interviewRequest.scheduledAt)));
  if (isBusy({ busy: mine.map((m) => m.at) }, at)) throw new ServiceError("Zu dieser Zeit hast du schon einen Gespr\xE4chstermin.", 409);
  const [res] = await db.update(interviewRequest).set({ status: "scheduled", scheduledAt: at, interviewerId: actor.id, closedById: null, reason: "", updatedAt: now }).where(and(eq(interviewRequest.id, r.id), eq(interviewRequest.status, "open")));
  if (res.affectedRows === 0) throw new ServiceError("Jemand anderes hat die Anfrage gerade bearbeitet.", 409);
  await enqueueDm(db, r.discordId, `Dein Gespr\xE4chstermin (Kennenlernen & Techcheck) bei der EUDEF steht: ${interviewWhen(at)} mit ${actor.callsign} auf dem TeamSpeak. Absagen kannst du auf deiner Profilseite im Portal.`, now);
}
async function declineInterview(db, actor, requestId, reason, now = /* @__PURE__ */ new Date()) {
  const text = reason.trim();
  if (!text) throw new ServiceError("Bitte gib einen Grund an.");
  const r = await loadRequest(db, requestId);
  const [res] = await db.update(interviewRequest).set({ status: "declined", closedById: actor.id, reason: text.slice(0, 500), updatedAt: now }).where(and(eq(interviewRequest.id, r.id), eq(interviewRequest.status, "open")));
  if (res.affectedRows === 0) throw new ServiceError("Die Anfrage ist nicht mehr offen.", 409);
  await enqueueDm(db, r.discordId, `Deine Terminanfrage bei der EUDEF wurde abgelehnt: ${text} Du kannst im Portal neue Wunschtermine w\xE4hlen.`, now);
}
async function cancelInterview(db, actor, requestId, reason, now = /* @__PURE__ */ new Date()) {
  const text = reason.trim();
  if (!text) throw new ServiceError("Bitte gib einen Grund an.");
  const r = await loadRequest(db, requestId);
  const [res] = await db.update(interviewRequest).set({ status: "cancelled", closedById: actor.id, closedByCandidate: false, reason: text.slice(0, 500), updatedAt: now }).where(and(eq(interviewRequest.id, r.id), eq(interviewRequest.status, "scheduled")));
  if (res.affectedRows === 0) throw new ServiceError("Dieser Termin ist nicht mehr best\xE4tigt.", 409);
  await enqueueDm(db, r.discordId, `Dein Gespr\xE4chstermin bei der EUDEF am ${r.scheduledAt ? interviewWhen(r.scheduledAt) : "\u2014"} wurde abgesagt: ${text} Bitte w\xE4hle im Portal neue Wunschtermine.`, now);
}
async function discordIdOf(db, memberId) {
  var _a;
  const [row] = await db.select({ id: externalIdentity.externalId }).from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "discord"), isNotNull(externalIdentity.confirmedAt))).limit(1);
  return (_a = row == null ? void 0 : row.id) != null ? _a : null;
}
async function enqueueDm(db, discordId, content, now = /* @__PURE__ */ new Date()) {
  await db.insert(outbox).values({ kind: "discord.dm", payload: { discordId, content }, runAfter: now, createdAt: now });
}
async function purgeInterviewRequests(db, now = /* @__PURE__ */ new Date()) {
  const cutoff = new Date(now.getTime() - INTERVIEW_RETENTION_DAYS * 864e5);
  const [res] = await db.delete(interviewRequest).where(and(
    lt(interviewRequest.updatedAt, cutoff),
    or(isNull(interviewRequest.scheduledAt), lt(interviewRequest.scheduledAt, cutoff))
  ));
  return res.affectedRows;
}

export { INTERVIEW_MAX_WINDOWS as I, saveAvailability as a, cancelByCandidate as b, cancelInterview as c, declineInterview as d, candidateView as e, INTERVIEW_MAX_OPTIONS as f, interviewerView as i, myAvailability as m, openInterviewCount as o, purgeInterviewRequests as p, requestInterview as r, scheduleInterview as s };
//# sourceMappingURL=interviews.mjs.map
