import { c as createError, g as getRequestIP, a as getCookie, b as deleteCookie, u as useRuntimeConfig, e as setCookie } from '../nitro/nitro.mjs';
import { t as externalIdentity, v as session, w as loginLog, x as accountSetting, y as discordClaim, z as discordAccount, q as recordEntry, g as auditLog, m as member, i as orgUnit, c as career, A as rank, p as post, h as memberPost, n as permissionGrant, l as permission, u as useDb } from './db.mjs';
import { randomBytes, createHash } from 'node:crypto';
import { and, eq, isNotNull, isNull, gt, desc, ne } from 'drizzle-orm';

function resolveAccess(facts) {
  if (facts.member) {
    if (facts.member.dischargedOn) return "discharged";
    return facts.unlocked ? "member" : "locked";
  }
  if (facts.pendingMatch) return "confirm";
  if (facts.openClaim) return "claim_pending";
  if (facts.profileCreated) return "guest";
  return "new";
}
function accessHome(state) {
  switch (state) {
    case "member":
      return "/portal";
    case "discharged":
      return "/portal/gesperrt";
    case "locked":
    case "claim_pending":
    case "guest":
      return "/portal/freischaltung";
    case "confirm":
    case "new":
      return "/login";
  }
}
function safeRedirectPath(value, fallback = "/portal") {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\r\n]/.test(value)) return fallback;
  return value;
}

const PERMISSIONS = [
  { key: "mission.approve", name: "Abweichende Slotlisten genehmigen", area: "Missionen", description: "Missionen genehmigen oder mit Begr\xFCndung ablehnen, deren Slotliste Begrenzungen missachtet (\u201ESlotlimits \xFCberschreiben\u201C mit echtem Versto\xDF) oder den Bereich eines Slots gegen\xFCber der Team-Vorlage \xE4ndert. Das gilt auch f\xFCr eigene Missionen." },
  { key: "mission.create", name: "Missionen erstellen", area: "Missionen" },
  { key: "slots.own", name: "Eigene Team-Vorlagen", area: "Missionen", description: "Eigene Gruppen- und Trupp-Vorlagen anlegen und beim Missionsbau nutzen \u2013 nur f\xFCr einen selbst sichtbar." },
  { key: "mission.manage", name: "Alle Missionen verwalten", area: "Missionen", description: "Briefing, Slots, Zeus-Modus und AAR jeder Mission. Eigene Missionen (Hauptzeus, Zeus, Missionsbauer) gehen immer." },
  { key: "event.edit", name: "Events nachbearbeiten", area: "Missionen", description: "Event-Details, Briefing, Missionszeit, Teilnehmer, Rollen und Bef\xF6rderungen \u2013 auch nach dem AAR." },
  { key: "event.offduty", name: "Offduty-Zeiten werten", area: "Missionen", description: "Offduties geben standardm\xE4\xDFig keine Zeiten. Mit dieser Funktion l\xE4sst sich das in der Nachbearbeitung freigeben \u2013 die Zeiten werden dann gutgeschrieben und z\xE4hlen f\xFCr den Mittelwert der Missionsdauer." },
  { key: "feedback.worst", name: "\u201ESchlechtester Spieler\u201C einsehen", area: "Missionen", description: "Stimmen und Begr\xFCndungen f\xFCr den schlechtesten Spieler in der Feedback-Auswertung. Ohne die Funktion sieht man nur den besten Spieler." },
  { key: "feedback.view", name: "Feedback mit Namen einsehen", area: "Missionen", description: "Wer welches Missionsfeedback geschrieben hat und wer noch aussteht, und das Feedback, das Mitglieder einzelnen Personen gegeben haben. Ohne die Funktion ist die Auswertung anonym." },
  { key: "promo.direct", name: "R\xE4nge \xE4ndern & Bef\xF6rderungen vormerken", area: "Bef\xF6rderungen", description: "Bef\xF6rdern, au\xDFerordentlich bef\xF6rdern, degradieren \u2013 sofort oder vorgemerkt. Vorgemerkte spricht der Zeus bei einer Mission aus, oder man spricht sie im Reiter Bef\xF6rderungen aus." },
  { key: "promo.propose", name: "Bef\xF6rderungen im AAR vorschlagen", area: "Bef\xF6rderungen", description: "Nur bei Hauptevents und Man\xF6vern: f\xE4llige Bef\xF6rderungen im AAR vorschlagen. Die Freigabe l\xE4uft weiter \xFCber \u201EBef\xF6rderungen aus AARs freigeben\u201C." },
  { key: "promo.approve", name: "Bef\xF6rderungen aus AARs freigeben", area: "Bef\xF6rderungen", description: "Vorgemerkte Bef\xF6rderungen freigeben oder ablehnen." },
  { key: "modset.edit", name: "Modset & optionale Mods bearbeiten", area: "Technik", description: "Kern-Mods, Creator DLCs, optionale Mods und Version des Modset-Presets." },
  { key: "changelog.edit", name: "Changelog pflegen", area: "Technik", description: "Eintr\xE4ge im Changelog anlegen, \xE4ndern und l\xF6schen." },
  { key: "signup.offConfirm", name: "Man\xF6ver-Abmeldungen einsehen & best\xE4tigen", area: "Missionen", description: "Gr\xFCnde von Abmeldungen vom Man\xF6ver sehen und die Abmeldungen best\xE4tigen oder mit Begr\xFCndung ablehnen. Wer die Funktion hat, meldet sich selbst und andere direkt best\xE4tigt ab." },
  { key: "signup.reserve", name: "Mitglieder auf Reserve setzen", area: "Missionen", description: "In der Teilnahme\xFCbersicht einer Mission. Mitglieder selbst w\xE4hlen nur Ja, Nein oder Sp\xE4ter." },
  { key: "slots.templates", name: "Slotvorlagen, Rollen & Bereiche bearbeiten", area: "Adminpanel", description: "Team-Vorlagen f\xFCr neue Missionen, Begrenzungen (z. B. 1 Sanit\xE4ter pro Gruppe), Rollenkatalog und Bereiche." },
  { key: "catalog.edit", name: "Karten, Loadouts & Funkger\xE4te pflegen", area: "Adminpanel", description: "Auswahllisten f\xFCr die Missionserstellung." },
  { key: "org.edit", name: "Organisation bearbeiten", area: "Adminpanel", description: "Organigramm, OEs, Dienstposten (Einheit, Soll-St\xE4rke, Voraussetzungen), Laufbahnen mit Wechselregeln und die Aufnahme-Checkliste." },
  { key: "ranks.edit", name: "R\xE4nge & Bef\xF6rderungsordnung bearbeiten", area: "Adminpanel", description: "R\xE4nge anlegen und \xE4ndern: ben\xF6tigte Stunden, Faktor f\xFCr die Mindestzeit, feste Tage, Ranggruppe und Reihenfolge." },
  { key: "person.career", name: "Laufbahn, Dienstposten & OE \xE4ndern", area: "Personal" },
  { key: "member.onboard", name: "Anw\xE4rter aufnehmen", area: "Personal", description: "Anw\xE4rter anlegen, die Aufnahme-Checkliste abhaken und in die Mannschaft \xFCbernehmen." },
  { key: "person.discord", name: "Discord-Konten zuordnen", area: "Personal", description: "Anfragen best\xE4tigen oder ablehnen, mit denen ein Discord-Konto einer Personalakte zugeordnet wird." },
  { key: "person.unlock", name: "Slotfreigaben vergeben", area: "Personal" },
  { key: "person.hours", name: "Stunden korrigieren & Stichtag setzen", area: "Personal" },
  { key: "person.notes", name: "Interne Notizen lesen & schreiben", area: "Personal", description: "Notizen in der Akte sieht nur, wer diese Funktion hat \u2013 das Mitglied selbst nur mit dieser Funktion." },
  { key: "person.leave", name: "Urlaubsantr\xE4ge best\xE4tigen", area: "Personal", description: "Offene Antr\xE4ge erscheinen in der Mitgliederliste." },
  { key: "person.records", name: "Sanktionen, Entlassungen & Sonstiges eintragen", area: "Personal" },
  { key: "person.recordsEdit", name: "Dienstakte korrigieren", area: "Personal", description: "Eintr\xE4ge der Dienstakte bearbeiten (Datum, Art, Text) oder l\xF6schen, z. B. bei Tippfehlern. \xC4ndert keine R\xE4nge, Laufbahnen oder Stunden. Jede Korrektur landet im Korrekturprotokoll der Akte." },
  { key: "person.sanction", name: "Sanktionen verh\xE4ngen & Z\xE4hler zur\xFCcksetzen", area: "Personal", description: "Sanktionen mit Wirkung verh\xE4ngen (Wartezeit beim Slotten, Rollensperre, Herabstufung) und den Z\xE4hler f\xFCr unentschuldigtes Fehlen zur\xFCcksetzen \u2013 wahlweise mit Aufheben laufender Sanktionen." },
  { key: "sanctions.rules", name: "Sanktionsstaffel bearbeiten", area: "Adminpanel", description: "Stufen der Wartezeit nach unentschuldigtem Fehlen und die Regel f\xFCr wiederholtes Fehlen in derselben Rolle." },
  { key: "sanc.kpf", name: "Sanktionen: Ebene Kompanief\xFChrung", area: "Sanktionsmatrix", description: "Darf Vergehen aller Stufen sanktionieren, f\xFCr die die Matrix die Kompanief\xFChrung oder eine niedrigere Ebene vorsieht." },
  { key: "sanc.stv", name: "Sanktionen: Ebene Stv. Kompanief\xFChrung", area: "Sanktionsmatrix", description: "Darf sanktionieren, wo die Matrix Stv. Kompanief\xFChrung, Zeus/Admin oder Zugf\xFChrung vorsieht." },
  { key: "sanc.zeus", name: "Sanktionen: Ebene Zeus/Admin", area: "Sanktionsmatrix", description: "Darf sanktionieren, wo die Matrix Zeus/Admin oder Zugf\xFChrung vorsieht. Die Zeus einer Mission (Zeus-Slot) haben diese Ebene f\xFCr Vergehen in ihrer Mission automatisch." },
  { key: "sanc.zgf", name: "Sanktionen: Ebene Zugf\xFChrung", area: "Sanktionsmatrix", description: "Darf sanktionieren, wo die Matrix die Zugf\xFChrung vorsieht." },
  { key: "person.sanctions", name: "Sanktionen in Dienstakten einsehen", area: "Personal" }
];
const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);
const keySet = new Set(PERMISSION_KEYS);
function isPermissionKey(value) {
  return keySet.has(value);
}
const SANCTION_LEVELS = [
  { key: "kpf", name: "Kompanief\xFChrung", level: 4, permission: "sanc.kpf" },
  { key: "stv", name: "Stv. Kompanief\xFChrung", level: 3, permission: "sanc.stv" },
  { key: "zeus", name: "Zeus/Admin", level: 2, permission: "sanc.zeus" },
  { key: "zgf", name: "Zugf\xFChrung", level: 1, permission: "sanc.zgf" }
];

function effectivePermissions(subject, grants) {
  var _a, _b;
  const result = /* @__PURE__ */ new Map();
  const add = (key, source) => {
    if (!PERMISSION_KEYS.includes(key)) return;
    const list = result.get(key);
    if (list) list.push(source);
    else result.set(key, [source]);
  };
  if (subject.isSuperuser) {
    for (const key of PERMISSION_KEYS) add(key, { kind: "superuser" });
  }
  if (subject.career) {
    for (const key of (_a = grants.byCareer[subject.career]) != null ? _a : []) add(key, { kind: "career", name: subject.career });
  }
  for (const post of subject.posts) {
    for (const key of (_b = grants.byPost[post]) != null ? _b : []) add(key, { kind: "post", name: post });
  }
  for (const key of grants.direct) add(key, { kind: "member" });
  return result;
}

const APP_TIME_ZONE = "Europe/Berlin";
const partsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit"
});
function toBerlin(instant) {
  const parts = {};
  for (const p of partsFormatter.formatToParts(instant)) {
    if (p.type !== "literal") parts[p.type] = Number(p.value);
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second
  };
}
function berlinOffsetMinutes(instant) {
  const b = toBerlin(instant);
  const asUtc = Date.UTC(b.year, b.month - 1, b.day, b.hour, b.minute, b.second);
  const truncated = Math.floor(instant.getTime() / 1e3) * 1e3;
  return Math.round((asUtc - truncated) / 6e4);
}
function fromBerlin(local) {
  const naive = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
  const offsetA = berlinOffsetMinutes(new Date(naive - 3 * 36e5));
  const offsetB = berlinOffsetMinutes(new Date(naive + 3 * 36e5));
  const candidates = [naive - offsetA * 6e4, naive - offsetB * 6e4].filter((t) => sameLocal(toBerlin(new Date(t)), local)).sort((x, y) => x - y);
  if (candidates.length > 0) return new Date(candidates[0]);
  return new Date(naive - Math.min(offsetA, offsetB) * 6e4);
}
function sameLocal(a, b) {
  return a.year === b.year && a.month === b.month && a.day === b.day && a.hour === b.hour && a.minute === b.minute;
}
function berlinDateTimeToUtc(date, time) {
  const d = parseIsoDate(date);
  const t = parseTime(time);
  if (!d || !t) throw new RangeError(`Ung\xFCltiges Datum/Uhrzeit: ${date} ${time}`);
  return fromBerlin({ ...d, ...t });
}
function parseTime(value) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}
function parseIsoDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  return validDate(Number(m[1]), Number(m[2]), Number(m[3]));
}
function formatIsoDate(d) {
  return `${d.year}-${pad(d.month)}-${pad(d.day)}`;
}
function formatGermanDate(date) {
  const d = parseIsoDate(date);
  if (!d) throw new RangeError(`Ung\xFCltiges Datum: ${date}`);
  return `${pad(d.day)}.${pad(d.month)}.${d.year}`;
}
function berlinDate(instant) {
  return formatIsoDate(toBerlin(instant));
}
function validDate(year, month, day) {
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
  return { year, month, day };
}
function pad(n) {
  return String(n).padStart(2, "0");
}

const SESSION_TTL_MS = {
  /** „Angemeldet bleiben“: 30 Tage, verlängert sich bei Nutzung */
  persistent: 30 * 24 * 36e5,
  /** Ohne: 12 Stunden ohne Aktivität; das Cookie endet zusätzlich mit dem Browser */
  short: 12 * 36e5
};
const TOUCH_INTERVAL_MS = 5 * 6e4;
function newSessionToken() {
  return randomBytes(32).toString("base64url");
}
function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}
async function saveDiscordAccount(db, snap, now = /* @__PURE__ */ new Date()) {
  await db.insert(discordAccount).values({ ...snap, checkedAt: now }).onDuplicateKeyUpdate({
    set: { name: snap.name, username: snap.username, onServer: snap.onServer, hasMemberRole: snap.hasMemberRole, checkedAt: now }
  });
}
async function updateGuildStatus(db, discordId, status, now = /* @__PURE__ */ new Date()) {
  await db.update(discordAccount).set({ ...status, checkedAt: now }).where(eq(discordAccount.discordId, discordId));
}
async function createSession(db, input, now = /* @__PURE__ */ new Date()) {
  const token = newSessionToken();
  const idHash = hashToken(token);
  const expiresAt = new Date(now.getTime() + (input.persistent ? SESSION_TTL_MS.persistent : SESSION_TTL_MS.short));
  await db.insert(session).values({
    idHash,
    discordId: input.discordId,
    memberId: input.memberId,
    persistent: input.persistent,
    device: input.device.slice(0, 255),
    ip: input.ip.slice(0, 45),
    createdAt: now,
    lastSeenAt: now,
    expiresAt
  });
  return { token, idHash, expiresAt };
}
async function findSession(db, token, now = /* @__PURE__ */ new Date()) {
  if (!token || token.length > 128) return null;
  const [row] = await db.select().from(session).where(and(
    eq(session.idHash, hashToken(token)),
    isNull(session.revokedAt),
    gt(session.expiresAt, now)
  )).limit(1);
  return row != null ? row : null;
}
async function touchSession(db, row, now = /* @__PURE__ */ new Date()) {
  if (now.getTime() - row.lastSeenAt.getTime() < TOUCH_INTERVAL_MS) return null;
  const expiresAt = new Date(now.getTime() + (row.persistent ? SESSION_TTL_MS.persistent : SESSION_TTL_MS.short));
  await db.update(session).set({ lastSeenAt: now, expiresAt }).where(eq(session.idHash, row.idHash));
  return expiresAt;
}
async function revokeSession(db, idHash, now = /* @__PURE__ */ new Date()) {
  await db.update(session).set({ revokedAt: now }).where(and(eq(session.idHash, idHash), isNull(session.revokedAt)));
}
async function revokeOtherSessions(db, discordId, keepIdHash, now = /* @__PURE__ */ new Date()) {
  const [result] = await db.update(session).set({ revokedAt: now }).where(and(
    eq(session.discordId, discordId),
    ne(session.idHash, keepIdHash),
    isNull(session.revokedAt)
  ));
  return result.affectedRows;
}
async function activeSessions(db, discordId, now = /* @__PURE__ */ new Date()) {
  return db.select({
    idHash: session.idHash,
    device: session.device,
    ip: session.ip,
    persistent: session.persistent,
    createdAt: session.createdAt,
    lastSeenAt: session.lastSeenAt
  }).from(session).where(and(
    eq(session.discordId, discordId),
    isNull(session.revokedAt),
    gt(session.expiresAt, now)
  )).orderBy(desc(session.lastSeenAt));
}
async function findIdentity(db, discordId) {
  const [row] = await db.select({
    identityId: externalIdentity.id,
    memberId: externalIdentity.memberId,
    linkedAt: externalIdentity.linkedAt,
    confirmedAt: externalIdentity.confirmedAt
  }).from(externalIdentity).innerJoin(member, eq(member.id, externalIdentity.memberId)).where(and(
    eq(externalIdentity.provider, "discord"),
    eq(externalIdentity.externalId, discordId),
    eq(member.kind, "person")
  )).limit(1);
  if (!row) return null;
  return { ...row, confirmed: row.confirmedAt !== null };
}
async function loadMemberCard(db, memberId) {
  const [row] = await db.select({
    id: member.id,
    callsign: member.callsign,
    rank: rank.name,
    rankInsignia: rank.insignia,
    career: career.name,
    orgUnit: orgUnit.name,
    isSuperuser: member.isSuperuser,
    dischargedOn: member.dischargedOn,
    dischargeReason: member.dischargeReason
  }).from(member).leftJoin(rank, eq(rank.id, member.rankId)).leftJoin(career, eq(career.id, member.careerId)).leftJoin(orgUnit, eq(orgUnit.id, member.orgUnitId)).where(eq(member.id, memberId)).limit(1);
  if (!row) return null;
  const posts = await db.select({ name: post.name }).from(memberPost).innerJoin(post, eq(post.id, memberPost.postId)).where(eq(memberPost.memberId, memberId)).orderBy(post.sort);
  return { ...row, posts: posts.map((p) => p.name) };
}
async function loadPermissions(db, card) {
  var _a, _b, _c, _d;
  const rows = await db.select({
    key: permission.key,
    career: career.name,
    post: post.name,
    memberId: permissionGrant.memberId
  }).from(permissionGrant).innerJoin(permission, eq(permission.id, permissionGrant.permissionId)).leftJoin(career, eq(career.id, permissionGrant.careerId)).leftJoin(post, eq(post.id, permissionGrant.postId));
  const byCareer = {};
  const byPost = {};
  const direct = [];
  for (const r of rows) {
    if (r.career) ((_b = byCareer[_a = r.career]) != null ? _b : byCareer[_a] = []).push(r.key);
    else if (r.post) ((_d = byPost[_c = r.post]) != null ? _d : byPost[_c] = []).push(r.key);
    else if (r.memberId === card.id) direct.push(r.key);
  }
  const effective = effectivePermissions({ isSuperuser: card.isSuperuser, career: card.career, posts: card.posts }, { byCareer, byPost, direct });
  return [...effective.keys()];
}
async function findOpenClaim(db, discordId) {
  const [row] = await db.select({ id: discordClaim.id, callsign: discordClaim.requestedCallsign, createdAt: discordClaim.createdAt }).from(discordClaim).where(and(eq(discordClaim.discordId, discordId), eq(discordClaim.status, "open"))).orderBy(desc(discordClaim.createdAt)).limit(1);
  return row != null ? row : null;
}
async function loadAccess(db, discordId, opts) {
  var _a;
  const [discordRows, identity] = await Promise.all([
    db.select().from(discordAccount).where(eq(discordAccount.discordId, discordId)).limit(1),
    findIdentity(db, discordId)
  ]);
  const discord = (_a = discordRows[0]) != null ? _a : null;
  let member$1 = null;
  if (identity == null ? void 0 : identity.confirmed) {
    const [m] = await db.select({ dischargedOn: member.dischargedOn }).from(member).where(eq(member.id, identity.memberId)).limit(1);
    member$1 = m != null ? m : null;
  }
  const claim = member$1 ? null : await findOpenClaim(db, discordId);
  const state = resolveAccess({
    member: member$1,
    pendingMatch: identity !== null && !identity.confirmed,
    openClaim: claim !== null,
    profileCreated: (discord == null ? void 0 : discord.profileCreatedAt) != null,
    unlocked: !opts.roleCheck || (discord == null ? void 0 : discord.hasMemberRole) === true
  });
  return { state, discordId, discord, identity, memberId: member$1 && identity ? identity.memberId : null, claim };
}
async function writeLoginLog(db, memberId, entry, now = /* @__PURE__ */ new Date()) {
  await db.insert(loginLog).values({ memberId, at: now, device: entry.device.slice(0, 255), ip: entry.ip.slice(0, 45) || null });
}
async function confirmIdentity(db, ctx, now = /* @__PURE__ */ new Date()) {
  await db.transaction(async (tx) => {
    await tx.update(externalIdentity).set({ confirmedAt: now, displayName: ctx.discordName.slice(0, 128) }).where(and(eq(externalIdentity.id, ctx.identity.identityId), isNull(externalIdentity.confirmedAt)));
    await tx.update(session).set({ memberId: ctx.identity.memberId }).where(eq(session.discordId, ctx.discordId));
    await tx.insert(recordEntry).values({
      memberId: ctx.identity.memberId,
      date: berlinDate(now),
      kind: "DISCORD",
      text: `Discord-Konto \u201E${ctx.discordName}\u201C bei der ersten Anmeldung best\xE4tigt.`,
      byId: ctx.identity.memberId
    });
    await tx.insert(auditLog).values({
      at: now,
      actorId: ctx.identity.memberId,
      action: "account.discord.confirm",
      entity: "member",
      entityId: String(ctx.identity.memberId),
      data: { discordId: ctx.discordId }
    });
  });
}
async function denyIdentity(db, ctx, now = /* @__PURE__ */ new Date()) {
  await db.transaction(async (tx) => {
    await tx.delete(externalIdentity).where(and(eq(externalIdentity.id, ctx.identity.identityId), isNull(externalIdentity.confirmedAt)));
    await tx.insert(auditLog).values({
      at: now,
      actorId: null,
      action: "account.discord.deny",
      entity: "member",
      entityId: String(ctx.identity.memberId),
      data: { discordId: ctx.discordId }
    });
  });
}
async function createProfile(db, discordId, now = /* @__PURE__ */ new Date()) {
  await db.update(discordAccount).set({ profileCreatedAt: now }).where(and(eq(discordAccount.discordId, discordId), isNull(discordAccount.profileCreatedAt)));
}
async function requestClaim(db, input, now = /* @__PURE__ */ new Date()) {
  await db.transaction(async (tx) => {
    const [open] = await tx.select({ id: discordClaim.id }).from(discordClaim).where(and(eq(discordClaim.discordId, input.discordId), eq(discordClaim.status, "open"))).limit(1);
    if (open) {
      await tx.update(discordClaim).set({ requestedCallsign: input.callsign, discordName: input.discordName, createdAt: now }).where(eq(discordClaim.id, open.id));
    } else {
      await tx.insert(discordClaim).values({ discordId: input.discordId, discordName: input.discordName.slice(0, 128), requestedCallsign: input.callsign, createdAt: now });
    }
    await tx.update(discordAccount).set({ profileCreatedAt: now }).where(and(eq(discordAccount.discordId, input.discordId), isNull(discordAccount.profileCreatedAt)));
  });
}
const ACCENTS = ["blue", "olive", "amber", "red", "neon-green", "neon-pink", "neon-cyan"];
const SLOT_VIEWS = ["tiles", "list"];
const DEFAULT_SETTINGS = {
  notifyMissions: true,
  notifySlot: true,
  notifyFeedback: true,
  notifyPromotion: true,
  accent: "blue",
  slotView: "tiles"
};
async function loadSettings(db, memberId) {
  const [row] = await db.select().from(accountSetting).where(eq(accountSetting.memberId, memberId)).limit(1);
  if (!row) return { ...DEFAULT_SETTINGS };
  const { memberId: _, ...settings } = row;
  return settings;
}
async function saveSettings(db, memberId, patch) {
  const next = { ...await loadSettings(db, memberId), ...patch };
  await db.insert(accountSetting).values({ memberId, ...next }).onDuplicateKeyUpdate({ set: next });
  return next;
}
async function loginHistory(db, memberId, limit = 20) {
  return db.select({ at: loginLog.at, device: loginLog.device, ip: loginLog.ip }).from(loginLog).where(eq(loginLog.memberId, memberId)).orderBy(desc(loginLog.at)).limit(limit);
}
async function confirmedDiscordLink(db, memberId) {
  const [row] = await db.select({
    discordId: externalIdentity.externalId,
    name: externalIdentity.displayName,
    since: externalIdentity.confirmedAt
  }).from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "discord"), isNotNull(externalIdentity.confirmedAt))).limit(1);
  return row != null ? row : null;
}

const DISCORD_SCOPES = ["identify", "guilds.members.read"];
class DiscordError extends Error {
}
const TIMEOUT_MS = 1e4;
function parseRoleIds(value) {
  const list = Array.isArray(value) ? value : String(value != null ? value : "").split(",");
  return list.map((v) => String(v).trim()).filter(Boolean);
}
function roleCheckEnabled(cfg) {
  return cfg.guildId !== "" && cfg.memberRoleIds.length > 0;
}
function isConfigured(cfg) {
  return cfg.clientId !== "" && cfg.clientSecret !== "";
}
function buildAuthorizeUrl(cfg, opts) {
  const url = new URL(cfg.authorizeUrl);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", cfg.clientId);
  url.searchParams.set("scope", DISCORD_SCOPES.join(" "));
  url.searchParams.set("redirect_uri", opts.redirectUri);
  url.searchParams.set("state", opts.state);
  url.searchParams.set("prompt", "none");
  return url.toString();
}
async function call(url, init) {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    throw new DiscordError(`Discord nicht erreichbar: ${error.message}`);
  }
}
async function exchangeCode(cfg, code, redirectUri) {
  const res = await call(`${cfg.apiBase}/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Authorization": `Basic ${Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64")}`
    },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri })
  });
  if (!res.ok) throw new DiscordError(`Token-Tausch fehlgeschlagen (${res.status})`);
  const body = await res.json();
  if (typeof body.access_token !== "string") throw new DiscordError("Antwort ohne Access-Token");
  return body.access_token;
}
async function fetchUser(cfg, accessToken) {
  const res = await call(`${cfg.apiBase}/users/@me`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new DiscordError(`Benutzer nicht lesbar (${res.status})`);
  const body = await res.json();
  if (typeof body.id !== "string" || !/^\d{5,32}$/.test(body.id) || typeof body.username !== "string") {
    throw new DiscordError("Unerwartete Antwort von /users/@me");
  }
  const name = typeof body.global_name === "string" && body.global_name.trim() ? body.global_name.trim() : body.username;
  return { id: body.id, username: body.username.slice(0, 64), name: name.slice(0, 128) };
}
function statusFromMember(cfg, body) {
  if (!body) return { onServer: false, hasMemberRole: false };
  const roles = Array.isArray(body.roles) ? body.roles.map(String) : [];
  return { onServer: true, hasMemberRole: cfg.memberRoleIds.some((id) => roles.includes(id)) };
}
async function fetchGuildStatus(cfg, accessToken) {
  if (!cfg.guildId) return { onServer: false, hasMemberRole: false };
  const res = await call(`${cfg.apiBase}/users/@me/guilds/${cfg.guildId}/member`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (res.status === 404) return statusFromMember(cfg, null);
  if (!res.ok) throw new DiscordError(`Server-Mitgliedschaft nicht lesbar (${res.status})`);
  return statusFromMember(cfg, await res.json());
}
async function fetchGuildStatusByBot(cfg, userId) {
  const res = await call(`${cfg.apiBase}/guilds/${cfg.guildId}/members/${userId}`, { headers: { Authorization: `Bot ${cfg.botToken}` } });
  if (res.status === 404) return statusFromMember(cfg, null);
  if (!res.ok) throw new DiscordError(`Server-Mitgliedschaft nicht lesbar (${res.status})`);
  return statusFromMember(cfg, await res.json());
}
async function revokeToken(cfg, accessToken) {
  try {
    await call(`${cfg.apiBase}/oauth2/token/revoke`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Authorization": `Basic ${Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64")}`
      },
      body: new URLSearchParams({ token: accessToken, token_type_hint: "access_token" })
    });
  } catch {
  }
}
async function sendDirectMessage(cfg, userId, content) {
  const headers = { "Authorization": `Bot ${cfg.botToken}`, "Content-Type": "application/json" };
  const ch = await call(`${cfg.apiBase}/users/@me/channels`, { method: "POST", headers, body: JSON.stringify({ recipient_id: userId }) });
  if (!ch.ok) throw new DiscordError(`DM-Kanal nicht erreichbar (${ch.status})`);
  const { id } = await ch.json();
  if (!id) throw new DiscordError("DM-Kanal ohne ID");
  const res = await call(`${cfg.apiBase}/channels/${id}/messages`, { method: "POST", headers, body: JSON.stringify({ content: content.slice(0, 2e3), allowed_mentions: { parse: [] } }) });
  if (!res.ok) throw new DiscordError(`DM nicht zugestellt (${res.status})`);
}

const SESSION_COOKIE = "eudef_session";
function useDiscordConfig() {
  var _a, _b, _c, _d;
  const { discord } = useRuntimeConfig();
  return {
    clientId: String((_a = discord.clientId) != null ? _a : ""),
    clientSecret: String((_b = discord.clientSecret) != null ? _b : ""),
    guildId: String((_c = discord.guildId) != null ? _c : ""),
    memberRoleIds: parseRoleIds(discord.memberRoleIds),
    botToken: String((_d = discord.botToken) != null ? _d : ""),
    apiBase: String(discord.apiBase).replace(/\/+$/, ""),
    authorizeUrl: String(discord.authorizeUrl)
  };
}
function cookieSecure() {
  const { session } = useRuntimeConfig();
  return session.cookieSecure !== false && String(session.cookieSecure) !== "false";
}
function setSessionCookie(event, token, persistentUntil) {
  setCookie(event, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: "lax",
    path: "/",
    ...persistentUntil ? { expires: persistentUntil } : {}
  });
}
function clearSessionCookie(event) {
  deleteCookie(event, SESSION_COOKIE, { path: "/", httpOnly: true, secure: cookieSecure(), sameSite: "lax" });
}
function requestIp(event) {
  var _a;
  return (_a = getRequestIP(event, { xForwardedFor: true })) != null ? _a : "";
}
async function getAuth(event) {
  if (event.context.auth !== void 0) return event.context.auth;
  let auth = null;
  const token = getCookie(event, SESSION_COOKIE);
  if (token) {
    const db = useDb();
    const session = await findSession(db, token);
    if (session) {
      const access = await loadAccess(db, session.discordId, { roleCheck: roleCheckEnabled(useDiscordConfig()) });
      auth = { ...access, session };
      const extended = await touchSession(db, session);
      if (extended && session.persistent) setSessionCookie(event, token, extended);
    }
  }
  event.context.auth = auth;
  return auth;
}
async function requireAuth(event, states) {
  const auth = await getAuth(event);
  if (!auth) throw createError({ statusCode: 401, statusMessage: "Nicht angemeldet" });
  if (states && !states.includes(auth.state)) throw createError({ statusCode: 403, statusMessage: "Kein Zugang" });
  return auth;
}
async function requireMember(event, states = ["member"]) {
  const auth = await requireAuth(event, states);
  if (auth.memberId === null) throw createError({ statusCode: 403, statusMessage: "Kein Zugang" });
  if (event.context.memberAuth) return event.context.memberAuth;
  const db = useDb();
  const card = await loadMemberCard(db, auth.memberId);
  if (!card) throw createError({ statusCode: 403, statusMessage: "Kein Zugang" });
  const permissions = auth.state === "member" ? await loadPermissions(db, card) : [];
  const memberAuth = { ...auth, memberId: auth.memberId, card, permissions };
  event.context.memberAuth = memberAuth;
  return memberAuth;
}
async function requirePermission(event, key) {
  const auth = await requireMember(event);
  if (!auth.permissions.includes(key)) throw createError({ statusCode: 403, statusMessage: "Fehlende Berechtigung" });
  return auth;
}

export { ACCENTS as A, clearSessionCookie as B, roleCheckEnabled as C, useDiscordConfig as D, loadMemberCard as E, createProfile as F, fetchGuildStatusByBot as G, updateGuildStatus as H, DiscordError as I, sendDirectMessage as J, loadPermissions as K, isConfigured as L, safeRedirectPath as M, buildAuthorizeUrl as N, exchangeCode as O, PERMISSIONS as P, fetchUser as Q, fetchGuildStatus as R, SLOT_VIEWS as S, revokeToken as T, saveDiscordAccount as U, loadAccess as V, createSession as W, setSessionCookie as X, accessHome as Y, activeSessions as a, loadSettings as b, confirmedDiscordLink as c, revokeOtherSessions as d, requirePermission as e, fromBerlin as f, parseTime as g, berlinDateTimeToUtc as h, SANCTION_LEVELS as i, berlinDate as j, formatGermanDate as k, loginHistory as l, effectivePermissions as m, isPermissionKey as n, requireAuth as o, parseIsoDate as p, requestClaim as q, requireMember as r, saveSettings as s, toBerlin as t, confirmIdentity as u, requestIp as v, writeLoginLog as w, denyIdentity as x, getAuth as y, revokeSession as z };
//# sourceMappingURL=auth.mjs.map
