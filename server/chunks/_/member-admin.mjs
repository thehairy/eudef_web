import { T as TAKEOVER_RANK_DEFAULT, t as today, j as leaveRangeText, l as loadRanks, k as loadPerson, b as loadPosts, r as requirementIssues, C as CANDIDATE_CAREER, m as takeOverBlocker, E as ENTRY_RANK, n as leaveRequestError, f as oeShortName, q as onboardingProgress$1 } from './people.mjs';
import { p as parseIsoDate, k as formatGermanDate } from './auth.mjs';
import { L as setting, A as rank, y as discordClaim, g as auditLog, m as member, t as externalIdentity, v as session, ad as leave, c as career, i as orgUnit, h as memberPost, ar as note, d as onboardingStep, as as onboardingProgress, at as onboarding, F as role, ak as unlock, r as rankTrack, q as recordEntry } from './db.mjs';
import { eq, and, isNull, inArray, sql } from 'drizzle-orm';

const TECHCHECK_EXPERIENCE = ["Keine", "Wenig", "Mittel", "Viel"];
const TECHCHECK_MODS = [
  { key: "ace", label: "ACE" },
  { key: "kat", label: "KAT" },
  { key: "acre", label: "ACRE" }
];
const TECHCHECK_CHECKS = [
  { key: "teamspeak", label: "TeamSpeak" },
  { key: "microphone", label: "Mikrofon" },
  { key: "radio", label: "Funk (ACRE)" },
  { key: "modset", label: "Modset geladen" },
  { key: "server", label: "Server-Join" }
];
const TECHCHECK_RESULTS = [
  { key: "passed", label: "bestanden" },
  { key: "retry", label: "wiederholen" },
  { key: "failed", label: "nicht bestanden" }
];
const TECHCHECK_MIN_BIRTH_YEAR = 1930;
function techcheckIssues(input) {
  var _a;
  const out = [];
  const day = parseIsoDate(input.day);
  if (!day) out.push("Bitte ein g\xFCltiges Datum angeben.");
  if (input.birthYear !== null) {
    const max = (_a = day == null ? void 0 : day.year) != null ? _a : (/* @__PURE__ */ new Date()).getUTCFullYear();
    if (!Number.isInteger(input.birthYear) || input.birthYear < TECHCHECK_MIN_BIRTH_YEAR || input.birthYear > max) {
      out.push(`Das Geburtsjahr muss zwischen ${TECHCHECK_MIN_BIRTH_YEAR} und ${max} liegen.`);
    }
  }
  if (input.armaHours !== null && (!Number.isFinite(input.armaHours) || input.armaHours < 0 || input.armaHours > 1e5)) {
    out.push("Die Arma-Stunden m\xFCssen eine Zahl ab 0 sein.");
  }
  return out;
}
function techcheckAge(birthYear, day) {
  const d = parseIsoDate(day);
  return d ? d.year - birthYear : null;
}
const yesNo = (v) => v ? "ja" : "nein";
const okProblem = (v) => v ? "ok" : "Problem";
function formatTechcheck(name, input) {
  const lines = [`Techcheck: ${name}`, formatGermanDate(input.day)];
  if (input.birthYear !== null) {
    const age = techcheckAge(input.birthYear, input.day);
    lines.push(`GB: ${input.birthYear}${age !== null ? ` (ca. ${age} J.)` : ""}`);
  }
  if (input.foundVia.trim()) lines.push(`gefunden \xFCber: ${input.foundVia.trim()}`);
  if (input.experience || input.armaHours !== null) {
    const hours = input.armaHours !== null ? `${input.armaHours.toLocaleString("de-DE")} h` : "";
    lines.push(`Arma 3 Erfahrung: ${[input.experience, hours && (input.experience ? `(${hours})` : hours)].filter(Boolean).join(" ")}`);
  }
  for (const m of TECHCHECK_MODS) {
    const v = input.mods[m.key];
    if (typeof v === "boolean") lines.push(`${m.label}: ${yesNo(v)}`);
  }
  if (input.previousUnits.trim()) lines.push(`Fr\xFChere Einheiten: ${input.previousUnits.trim()}`);
  const checks = TECHCHECK_CHECKS.filter((c) => typeof input.checks[c.key] === "boolean").map((c) => `${c.label} ${okProblem(input.checks[c.key])}`);
  if (checks.length) lines.push(`Technik: ${checks.join(", ")}`);
  if (input.dlcs.length) lines.push(`DLCs: ${input.dlcs.join(", ")}`);
  if (input.result) lines.push(`Ergebnis: ${TECHCHECK_RESULTS.find((r) => r.key === input.result).label}`);
  if (input.remark.trim()) lines.push(`Bemerkung: ${input.remark.trim()}`);
  return lines.join("\n");
}
function isTechcheckStep(text) {
  return /tech[\s-]*check/i.test(text);
}

var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
class ServiceError extends Error {
  constructor(message, status = 400, confirm) {
    super(message);
    __publicField(this, "status", status);
    __publicField(this, "confirm", confirm);
  }
}
const DISCORD_ID = /^\d{17,20}$/;
const MAIN_CAREER = "Mannschaft";
function fmtDay(day) {
  const [y, m, d] = day.split("-");
  return `${d}.${m}.${y}`;
}
async function addRecord(db, actor, entry) {
  var _a;
  await db.insert(recordEntry).values({
    memberId: entry.memberId,
    date: (_a = entry.date) != null ? _a : today(),
    kind: entry.kind,
    text: entry.text,
    byId: actor.id,
    byName: actor.callsign,
    comment: entry.comment || null
  });
}
async function audit(db, actor, action, memberId, data = {}) {
  await db.insert(auditLog).values({ actorId: actor.id, action, entity: "member", entityId: String(memberId), data });
}
async function requirePerson(db, memberId) {
  const [m] = await db.select({ id: member.id, callsign: member.callsign, dischargedOn: member.dischargedOn }).from(member).where(and(eq(member.id, memberId), eq(member.kind, "person"))).limit(1);
  if (!m) throw new ServiceError("Diese Person gibt es nicht.", 404);
  return m;
}
async function careerIdByName(db, name) {
  const [c] = await db.select({ id: career.id }).from(career).where(eq(career.name, name)).limit(1);
  if (!c) throw new ServiceError(`Die Laufbahn \u201E${name}\u201C fehlt in den Stammdaten.`, 500);
  return c.id;
}
async function rankByName(db, careerId, name) {
  var _a;
  const rows = await db.select({ id: rank.id, careerId: rankTrack.careerId }).from(rank).innerJoin(rankTrack, eq(rankTrack.id, rank.trackId)).where(eq(rank.name, name)).orderBy(rankTrack.sort);
  const pick = (_a = rows.find((r) => r.careerId === careerId)) != null ? _a : rows[0];
  return pick ? { id: pick.id, name } : null;
}
async function entryRankId(db, careerId) {
  const pick = await rankByName(db, careerId, ENTRY_RANK);
  if (!pick) throw new ServiceError(`Der Rang \u201E${ENTRY_RANK}\u201C fehlt in den Stammdaten.`, 500);
  return pick.id;
}
const TAKEOVER_RANK_KEY = "takeoverRankId";
async function takeoverRank(db) {
  var _a;
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, TAKEOVER_RANK_KEY)).limit(1);
  const configuredId = typeof (row == null ? void 0 : row.value) === "number" ? row.value : null;
  if (configuredId) {
    const [r] = await db.select({ id: rank.id, name: rank.name }).from(rank).where(eq(rank.id, configuredId)).limit(1);
    if (r) return { ...r, configured: true };
  }
  const careerId = await careerIdByName(db, MAIN_CAREER);
  const pick = (_a = await rankByName(db, careerId, TAKEOVER_RANK_DEFAULT)) != null ? _a : await rankByName(db, careerId, ENTRY_RANK);
  if (!pick) throw new ServiceError(`Der Rang \u201E${TAKEOVER_RANK_DEFAULT}\u201C fehlt in den Stammdaten.`, 500);
  return { ...pick, configured: false };
}
async function setTakeoverRank(db, actor, rankId) {
  if (rankId === null) {
    await db.delete(setting).where(eq(setting.key, TAKEOVER_RANK_KEY));
    return;
  }
  const [r] = await db.select({ id: rank.id }).from(rank).where(eq(rank.id, rankId)).limit(1);
  if (!r) throw new ServiceError("Diesen Rang gibt es nicht.", 404);
  await db.insert(setting).values({ key: TAKEOVER_RANK_KEY, value: rankId, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: rankId, updatedById: actor.id } });
}
async function assertDiscordFree(db, discordId, memberId) {
  const [taken] = await db.select({ memberId: externalIdentity.memberId, callsign: member.callsign }).from(externalIdentity).innerJoin(member, eq(member.id, externalIdentity.memberId)).where(and(eq(externalIdentity.provider, "discord"), eq(externalIdentity.externalId, discordId))).limit(1);
  if (taken && taken.memberId !== memberId) {
    throw new ServiceError(`Die Discord-ID geh\xF6rt schon zu \u201E${taken.callsign}\u201C. Dort zuerst die Verbindung trennen.`, 409);
  }
}
function checkDiscordId(value) {
  const id = value.trim();
  if (!DISCORD_ID.test(id)) throw new ServiceError("Die Discord-ID hat 17 bis 20 Ziffern (Entwicklermodus \u203A Rechtsklick \u203A \u201EBenutzer-ID kopieren\u201C).");
  return id;
}
async function linkDiscord(db, actor, memberId, rawId, now = /* @__PURE__ */ new Date()) {
  const discordId = checkDiscordId(rawId);
  await requirePerson(db, memberId);
  await assertDiscordFree(db, discordId, memberId);
  await db.transaction(async (tx) => {
    const [old] = await tx.select({ externalId: externalIdentity.externalId }).from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "discord"))).limit(1);
    if ((old == null ? void 0 : old.externalId) === discordId) throw new ServiceError("Diese Discord-ID ist bereits verbunden.", 409);
    await tx.delete(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "discord")));
    if (old) await tx.update(session).set({ revokedAt: now, memberId: null }).where(and(eq(session.discordId, old.externalId), isNull(session.revokedAt)));
    await tx.insert(externalIdentity).values({ memberId, provider: "discord", externalId: discordId, via: "Zuordnung durch Verwaltung", linkedAt: now });
    await addRecord(tx, actor, { memberId, kind: "DISCORD", text: `Discord-ID ${discordId} verbunden; Best\xE4tigung bei der n\xE4chsten Anmeldung.` });
    await audit(tx, actor, "member.discord.link", memberId, { discordId });
  });
}
async function unlinkDiscord(db, actor, memberId, now = /* @__PURE__ */ new Date()) {
  await requirePerson(db, memberId);
  const [link] = await db.select().from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "discord"))).limit(1);
  if (!link) throw new ServiceError("Es ist kein Discord-Konto verbunden.", 409);
  await db.transaction(async (tx) => {
    await tx.delete(externalIdentity).where(eq(externalIdentity.id, link.id));
    await tx.update(session).set({ revokedAt: now, memberId: null }).where(and(eq(session.discordId, link.externalId), isNull(session.revokedAt)));
    await addRecord(tx, actor, { memberId, kind: "DISCORD", text: `Discord-Verbindung getrennt (${link.displayName || link.externalId}).` });
    await audit(tx, actor, "member.discord.unlink", memberId, { discordId: link.externalId });
  });
}
async function decideClaim(db, actor, claimId, input, now = /* @__PURE__ */ new Date()) {
  var _a;
  const [claim] = await db.select().from(discordClaim).where(eq(discordClaim.id, claimId)).limit(1);
  if (!claim || claim.status !== "open") throw new ServiceError("Diese Anfrage ist nicht mehr offen.", 409);
  if (!input.accept) {
    await db.update(discordClaim).set({ status: "rejected", decidedAt: now, decidedById: actor.id }).where(eq(discordClaim.id, claimId));
    await db.insert(auditLog).values({ actorId: actor.id, action: "member.discord.claim.reject", entity: "discord_claim", entityId: String(claimId), data: { discordId: claim.discordId } });
    return null;
  }
  let memberId = (_a = input.memberId) != null ? _a : null;
  if (!memberId) {
    const [m] = await db.select({ id: member.id }).from(member).where(and(eq(member.callsign, claim.requestedCallsign), eq(member.kind, "person"))).limit(1);
    if (!m) throw new ServiceError(`Keine Akte mit dem Callsign \u201E${claim.requestedCallsign}\u201C. Bitte die Akte ausw\xE4hlen.`);
    memberId = m.id;
  }
  const person = await requirePerson(db, memberId);
  await assertDiscordFree(db, claim.discordId, memberId);
  await db.transaction(async (tx) => {
    const [old] = await tx.select({ externalId: externalIdentity.externalId }).from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "discord"))).limit(1);
    await tx.delete(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "discord")));
    if (old && old.externalId !== claim.discordId) {
      await tx.update(session).set({ revokedAt: now, memberId: null }).where(and(eq(session.discordId, old.externalId), isNull(session.revokedAt)));
    }
    await tx.insert(externalIdentity).values({
      memberId,
      provider: "discord",
      externalId: claim.discordId,
      displayName: claim.discordName,
      via: "Anfrage best\xE4tigt",
      linkedAt: now,
      confirmedAt: now
    });
    await tx.update(discordClaim).set({ status: "accepted", memberId, decidedAt: now, decidedById: actor.id }).where(eq(discordClaim.id, claimId));
    await tx.update(session).set({ memberId }).where(eq(session.discordId, claim.discordId));
    await addRecord(tx, actor, {
      memberId,
      kind: "DISCORD",
      text: `Discord-Konto \u201E${claim.discordName}\u201C zugeordnet (Anfrage vom ${fmtDay(today(claim.createdAt))}).`
    });
    await audit(tx, actor, "member.discord.claim.accept", memberId, { discordId: claim.discordId, claimId });
  });
  return { memberId, callsign: person.callsign };
}
async function createCandidate(db, actor, input, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d;
  const callsign = input.callsign.trim();
  if (!callsign) throw new ServiceError("Bitte Name / Callsign angeben.");
  const [dupe] = await db.select({ id: member.id }).from(member).where(eq(member.callsign, callsign)).limit(1);
  if (dupe) throw new ServiceError(`Das Callsign \u201E${callsign}\u201C ist schon vergeben.`, 409);
  const discord = ((_a = input.discord) != null ? _a : "").trim();
  const discordId = DISCORD_ID.test(discord) ? discord : null;
  if (discordId) await assertDiscordFree(db, discordId, null);
  const careerId = await careerIdByName(db, CANDIDATE_CAREER);
  const rankId = await entryRankId(db, careerId);
  let orgUnitId = (_b = input.orgUnitId) != null ? _b : null;
  if (orgUnitId) {
    const [u] = await db.select({ id: orgUnit.id }).from(orgUnit).where(eq(orgUnit.id, orgUnitId)).limit(1);
    if (!u) throw new ServiceError("Diese OE gibt es nicht.");
  } else {
    const [u] = await db.select({ id: orgUnit.id }).from(orgUnit).where(eq(orgUnit.kind, "unassigned")).limit(1);
    orgUnitId = (_c = u == null ? void 0 : u.id) != null ? _c : null;
  }
  const joinedOn = input.joinedOn || today(now);
  const recruitedBy = ((_d = input.recruitedBy) != null ? _d : "").trim();
  return db.transaction(async (tx) => {
    const [res] = await tx.insert(member).values({ callsign, kind: "person", careerId, rankId, orgUnitId, joinedOn, lastPromotionOn: joinedOn });
    const memberId = res.insertId;
    await tx.insert(onboarding).values({ memberId, startedOn: joinedOn, startedById: actor.id, discordName: discordId ? "" : discord, recruitedBy });
    if (discordId) {
      await tx.insert(externalIdentity).values({ memberId, provider: "discord", externalId: discordId, via: "Aufnahme", linkedAt: now });
    }
    await addRecord(tx, actor, {
      memberId,
      kind: "EINTRITT",
      date: joinedOn,
      text: `Als ${CANDIDATE_CAREER} aufgenommen (Rang ${ENTRY_RANK})${recruitedBy ? `, geworben von ${recruitedBy}` : ""}.`
    });
    await audit(tx, actor, "member.create", memberId, { callsign, discordId, orgUnitId });
    return memberId;
  });
}
async function candidateProgress(db, memberId) {
  const [steps, done] = await Promise.all([
    db.select({ id: onboardingStep.id }).from(onboardingStep),
    db.select({ stepId: onboardingProgress.stepId }).from(onboardingProgress).where(eq(onboardingProgress.memberId, memberId))
  ]);
  return onboardingProgress$1(steps.map((x) => x.id), done.map((x) => x.stepId));
}
async function setOnboardingStep(db, actor, memberId, stepId, done) {
  const person = await loadPerson(db, memberId);
  if (!person) throw new ServiceError("Diese Person gibt es nicht.", 404);
  if (person.career !== CANDIDATE_CAREER) throw new ServiceError("Die Aufnahme-Checkliste gilt nur f\xFCr Anw\xE4rter.", 409);
  const [step] = await db.select({ id: onboardingStep.id }).from(onboardingStep).where(eq(onboardingStep.id, stepId)).limit(1);
  if (!step) throw new ServiceError("Diesen Punkt gibt es nicht.", 404);
  if (done) {
    await db.insert(onboardingProgress).values({ memberId, stepId, doneOn: today(), doneById: actor.id }).onDuplicateKeyUpdate({ set: { doneOn: sql`${onboardingProgress.doneOn}` } });
  } else {
    await db.delete(onboardingProgress).where(and(eq(onboardingProgress.memberId, memberId), eq(onboardingProgress.stepId, stepId)));
  }
}
async function takeOver(db, actor, memberId, now = /* @__PURE__ */ new Date()) {
  const person = await loadPerson(db, memberId);
  if (!person) throw new ServiceError("Diese Person gibt es nicht.", 404);
  const blocker = takeOverBlocker(person, await candidateProgress(db, memberId));
  if (blocker) throw new ServiceError(blocker, 409);
  const careerId = await careerIdByName(db, MAIN_CAREER);
  const rank = await takeoverRank(db);
  const day = today(now);
  await db.transaction(async (tx) => {
    await tx.update(member).set({ careerId, rankId: rank.id, lastPromotionOn: day }).where(eq(member.id, memberId));
    await tx.update(onboarding).set({ completedAt: now }).where(eq(onboarding.memberId, memberId));
    await addRecord(tx, actor, { memberId, kind: "LAUFBAHN", date: day, text: `In die Mannschaft \xFCbernommen: ${CANDIDATE_CAREER} \u2192 ${MAIN_CAREER}, Rang ${rank.name}.` });
    await audit(tx, actor, "member.takeover", memberId);
  });
}
async function requestLeave(db, memberId, input, now = /* @__PURE__ */ new Date()) {
  const error = leaveRequestError(input);
  if (error) throw new ServiceError(error);
  const [res] = await db.insert(leave).values({
    memberId,
    fromOn: input.fromOn,
    toOn: input.toOn || null,
    reason: input.reason.trim().slice(0, 255),
    status: "pending",
    requestedAt: now
  });
  return res.insertId;
}
async function withdrawLeave(db, memberId, leaveId) {
  const [res] = await db.delete(leave).where(and(eq(leave.id, leaveId), eq(leave.memberId, memberId), eq(leave.status, "pending")));
  if (res.affectedRows === 0) throw new ServiceError("Nur offene eigene Antr\xE4ge lassen sich zur\xFCckziehen.", 409);
}
async function decideLeave(db, actor, leaveId, approve, now = /* @__PURE__ */ new Date()) {
  const [l] = await db.select().from(leave).where(eq(leave.id, leaveId)).limit(1);
  if (!l || l.status !== "pending") throw new ServiceError("Dieser Antrag ist nicht mehr offen.", 409);
  await db.transaction(async (tx) => {
    await tx.update(leave).set({ status: approve ? "approved" : "rejected", decidedById: actor.id, decidedAt: now }).where(eq(leave.id, leaveId));
    const range = leaveRangeText(l, fmtDay);
    await addRecord(tx, actor, {
      memberId: l.memberId,
      kind: "SONSTIGES",
      date: today(now),
      text: `Urlaub ${range} ${approve ? "best\xE4tigt" : "abgelehnt"}${l.reason ? ` (${l.reason})` : ""}.`
    });
    await audit(tx, actor, approve ? "member.leave.approve" : "member.leave.reject", l.memberId, { leaveId });
  });
  return l.memberId;
}
async function addNote(db, actor, memberId, text) {
  const body = text.trim();
  if (!body) throw new ServiceError("Die Notiz ist leer.");
  await requirePerson(db, memberId);
  await db.insert(note).values({ memberId, byId: actor.id, text: body });
}
async function deleteNote(db, memberId, noteId) {
  const [res] = await db.delete(note).where(and(eq(note.id, noteId), eq(note.memberId, memberId)));
  if (res.affectedRows === 0) throw new ServiceError("Diese Notiz gibt es nicht.", 404);
}
async function recordTechcheck(db, actor, memberId, input, opts) {
  var _a;
  const person = await loadPerson(db, memberId);
  if (!person) throw new ServiceError("Diese Person gibt es nicht.", 404);
  const issues = techcheckIssues(input);
  if (issues.length) throw new ServiceError(issues[0]);
  const candidate = person.career === CANDIDATE_CAREER;
  if ((opts.completeStep || opts.takeRecruiter) && candidate && !opts.canOnboard) {
    throw new ServiceError("F\xFCr \xC4nderungen an der Aufnahme fehlt dir das Recht \u201EAnw\xE4rter aufnehmen\u201C.", 403);
  }
  const text = formatTechcheck(person.callsign, input);
  const step = opts.completeStep && candidate && input.result === "passed" ? (_a = (await db.select({ id: onboardingStep.id, text: onboardingStep.text }).from(onboardingStep)).find((x) => isTechcheckStep(x.text))) != null ? _a : null : null;
  const recruiter = opts.takeRecruiter && candidate ? input.foundVia.trim().slice(0, 128) : "";
  return db.transaction(async (tx) => {
    const [res] = await tx.insert(note).values({ memberId, byId: actor.id, text });
    let stepDone = false;
    if (step) {
      await tx.insert(onboardingProgress).values({ memberId, stepId: step.id, doneOn: input.day, doneById: actor.id }).onDuplicateKeyUpdate({ set: { doneOn: sql`${onboardingProgress.doneOn}` } });
      stepDone = true;
    }
    let recruiterSet = false;
    if (recruiter) {
      const [r] = await tx.update(onboarding).set({ recruitedBy: recruiter }).where(and(eq(onboarding.memberId, memberId), eq(onboarding.recruitedBy, "")));
      recruiterSet = r.affectedRows > 0;
    }
    await audit(tx, actor, "member.techcheck", memberId, { noteId: res.insertId, result: input.result, stepDone, recruiterSet });
    return { noteId: res.insertId, text, stepDone, recruiterSet };
  });
}
async function updateAssignment(db, actor, memberId, input) {
  var _a, _b, _c;
  const ranks = await loadRanks(db);
  const person = await loadPerson(db, memberId, { ranks });
  if (!person) throw new ServiceError("Diese Person gibt es nicht.", 404);
  const [careers, posts, units] = await Promise.all([
    db.select({ id: career.id, name: career.name }).from(career),
    loadPosts(db),
    db.select({ id: orgUnit.id, name: orgUnit.name }).from(orgUnit)
  ]);
  const career$1 = careers.find((c) => c.id === input.careerId);
  if (!career$1) throw new ServiceError("Diese Laufbahn gibt es nicht.");
  const postIds = [...new Set(input.postIds)];
  const unknown = postIds.filter((id) => !posts.some((p) => p.id === id));
  if (unknown.length) throw new ServiceError("Unbekannter Dienstposten.");
  if (input.orgUnitId !== null && !units.some((u) => u.id === input.orgUnitId)) throw new ServiceError("Diese OE gibt es nicht.");
  const added = posts.filter((p) => postIds.includes(p.id) && !person.postIds.includes(p.id));
  const removed = posts.filter((p) => person.postIds.includes(p.id) && !postIds.includes(p.id));
  const issues = added.flatMap((p) => requirementIssues(p, { rankId: person.rankId, career: career$1.name }, ranks).map((i) => `${p.name}: ${i} fehlt`));
  if (issues.length && !input.confirm) throw new ServiceError("Voraussetzungen nicht erf\xFCllt. Trotzdem vergeben?", 409, issues);
  const day = input.date || today();
  const comment = ((_a = input.note) == null ? void 0 : _a.trim()) || null;
  const careerChanged = career$1.id !== person.careerId;
  const unitChanged = ((_b = input.orgUnitId) != null ? _b : null) !== ((_c = person.orgUnitId) != null ? _c : null);
  if (!careerChanged && !unitChanged && !added.length && !removed.length) return { changed: false };
  await db.transaction(async (tx) => {
    var _a2;
    if (careerChanged || unitChanged) await tx.update(member).set({ careerId: career$1.id, orgUnitId: input.orgUnitId }).where(eq(member.id, memberId));
    if (careerChanged) {
      await addRecord(tx, actor, { memberId, kind: "LAUFBAHN", date: day, comment, text: `Laufbahnwechsel: ${(_a2 = person.career) != null ? _a2 : "\u2013"} \u2192 ${career$1.name}.` });
    }
    if (removed.length) {
      await tx.delete(memberPost).where(and(eq(memberPost.memberId, memberId), inArray(memberPost.postId, removed.map((p) => p.id))));
      await addRecord(tx, actor, { memberId, kind: "DIENSTPOSTEN", date: day, comment, text: `Dienstposten abgegeben: ${removed.map((p) => p.name).join(", ")}.` });
    }
    if (added.length) {
      await tx.insert(memberPost).values(added.map((p) => ({ memberId, postId: p.id, since: day })));
      await addRecord(tx, actor, {
        memberId,
        kind: "DIENSTPOSTEN",
        date: day,
        comment,
        text: `Dienstposten \xFCbernommen: ${added.map((p) => p.name).join(", ")}${issues.length ? ` (trotz fehlender Voraussetzung: ${issues.join("; ")})` : ""}.`
      });
    }
    if (unitChanged) {
      const name = (id) => {
        var _a3, _b2;
        return id ? oeShortName((_b2 = (_a3 = units.find((u) => u.id === id)) == null ? void 0 : _a3.name) != null ? _b2 : "\u2013") : "\u2013";
      };
      await addRecord(tx, actor, { memberId, kind: "SONSTIGES", date: day, comment, text: `Versetzung: ${name(person.orgUnitId)} \u2192 ${name(input.orgUnitId)}.` });
    }
    await audit(tx, actor, "member.assignment", memberId, {
      careerId: career$1.id,
      added: added.map((p) => p.id),
      removed: removed.map((p) => p.id),
      orgUnitId: input.orgUnitId,
      confirmed: issues
    });
  });
  return { changed: true };
}
async function setUnlock(db, actor, memberId, roleId, level) {
  await requirePerson(db, memberId);
  const [role$1] = await db.select({ id: role.id, name: role.name }).from(role).where(eq(role.id, roleId)).limit(1);
  if (!role$1) throw new ServiceError("Diese Rolle gibt es nicht.", 404);
  if (level === null) {
    await db.delete(unlock).where(and(eq(unlock.memberId, memberId), eq(unlock.roleId, roleId)));
  } else {
    await db.insert(unlock).values({ memberId, roleId, level, source: null }).onDuplicateKeyUpdate({ set: { level, source: null } });
  }
  await audit(db, actor, "member.unlock", memberId, { roleId, role: role$1.name, level });
}
const UL_LABEL = { "-": "Keine Freigabe", "2": "Fest ab 2nd UP", "1": "Fest ab 1st UP", "X": "Freigeschaltet", "N": "Verboten" };
async function setUnlocks(db, actor, memberId, changes, note = "") {
  await requirePerson(db, memberId);
  if (!changes.length) return 0;
  return db.transaction(async (tx) => {
    var _a, _b, _c;
    const roles = await tx.select({ id: role.id, name: role.name }).from(role).where(inArray(role.id, changes.map((c) => c.roleId)));
    const current = await tx.select({ roleId: unlock.roleId, level: unlock.level }).from(unlock).where(eq(unlock.memberId, memberId));
    const lines = [];
    for (const c of changes) {
      const role = roles.find((r) => r.id === c.roleId);
      if (!role) throw new ServiceError("Diese Rolle gibt es nicht.", 404);
      const before = (_b = (_a = current.find((u) => u.roleId === c.roleId)) == null ? void 0 : _a.level) != null ? _b : "-";
      const after = (_c = c.level) != null ? _c : "-";
      if (before === after) continue;
      await setUnlock(tx, actor, memberId, c.roleId, c.level);
      lines.push(`${role.name}: ${UL_LABEL[before]} \u2192 ${UL_LABEL[after]}`);
    }
    if (lines.length) {
      await addRecord(tx, actor, { memberId, kind: "QUALIFIKATION", text: `Slotfreigaben: ${lines.join("; ")}${note.trim() ? ` \u2013 ${note.trim()}` : ""}` });
    }
    return lines.length;
  });
}

export { ServiceError as S, TECHCHECK_RESULTS as T, decideLeave as a, unlinkDiscord as b, deleteNote as c, decideClaim as d, addNote as e, setOnboardingStep as f, takeOver as g, recordTechcheck as h, isTechcheckStep as i, TECHCHECK_EXPERIENCE as j, TECHCHECK_CHECKS as k, linkDiscord as l, TECHCHECK_MODS as m, setUnlocks as n, createCandidate as o, requestLeave as r, setTakeoverRank as s, takeoverRank as t, updateAssignment as u, withdrawLeave as w };
//# sourceMappingURL=member-admin.mjs.map
