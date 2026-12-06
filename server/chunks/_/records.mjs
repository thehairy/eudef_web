import { S as ServiceError } from './member-admin.mjs';
import { t as today } from './people.mjs';
import { k as formatGermanDate, p as parseIsoDate } from './auth.mjs';
import { q as recordEntry, av as recordFix, m as member, g as auditLog, T as mission, a8 as slotAssignment, ab as signup, B as slotGroup, D as slot } from './db.mjs';
import { and, eq, gt, inArray } from 'drizzle-orm';

const PERSON_RIGHTS = ["person.sanction", "person.career", "person.unlock", "person.hours", "person.records", "promo.direct", "person.discord"];
const SANCTION_LEVEL_RIGHTS = ["sanc.kpf", "sanc.stv", "sanc.zeus", "sanc.zgf"];
function dossierAccess(perms, self, superuser = false) {
  const ownLocked = ownDossierLocked(self, superuser);
  const has = (k) => perms.includes(k);
  const admin = PERSON_RIGHTS.some(has) || SANCTION_LEVEL_RIGHTS.some(has);
  const tabs = ["ov", "ops", "fb"];
  if (has("person.sanctions")) tabs.push("akte");
  tabs.push("qual");
  if (has("person.notes")) tabs.push("notes");
  if (self && has("member.onboard")) tabs.push("anw");
  if (admin) tabs.push("adm");
  return {
    self,
    ownLocked,
    tabs,
    admin,
    can: {
      career: has("person.career"),
      unlock: has("person.unlock"),
      discord: has("person.discord"),
      rank: has("promo.direct"),
      hours: has("person.hours"),
      records: has("person.records") && !ownLocked,
      sanction: (has("person.sanction") || SANCTION_LEVEL_RIGHTS.some(has)) && !ownLocked,
      notes: has("person.notes"),
      leaveDecide: has("person.leave"),
      onboard: has("member.onboard")
    },
    see: {
      sanctions: has("person.sanctions"),
      notes: has("person.notes"),
      personFeedback: self || has("feedback.view"),
      feedbackNames: has("feedback.view"),
      absenceReasons: self || has("signup.offConfirm"),
      leave: self || has("person.leave"),
      discord: self || has("person.discord")
    }
  };
}
function ownDossierLocked(self, superuser = false) {
  return self && !superuser;
}

const EDITABLE_RECORD_KINDS = ["EINTRITT", "BEF\xD6RDERUNG", "DEGRADIERUNG", "LAUFBAHN", "DIENSTPOSTEN", "DISCORD", "SANKTION", "ENTLASSUNG", "WIEDERAUFNAHME", "QUALIFIKATION", "KORREKTUR", "SONSTIGES"];
async function logRecord(db, memberId, kind, text, by, date, operationId) {
  var _a, _b;
  await db.insert(recordEntry).values({ memberId, date: date != null ? date : today(), kind, text: text.slice(0, 4e3), byId: (_a = by == null ? void 0 : by.id) != null ? _a : null, byName: (_b = by == null ? void 0 : by.callsign) != null ? _b : "", operationId: operationId != null ? operationId : null });
}
async function requireMember(db, memberId) {
  const [m] = await db.select({ id: member.id, callsign: member.callsign, dischargedOn: member.dischargedOn }).from(member).where(and(eq(member.id, memberId), eq(member.kind, "person")));
  if (!m) throw new ServiceError("Mitglied nicht gefunden.", 404);
  return m;
}
async function dischargeMember(db, actor, memberId, why, opts = {}, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d;
  const m = await requireMember(db, memberId);
  if (m.dischargedOn) return false;
  const day = (_a = opts.date) != null ? _a : today(now);
  await db.update(member).set({ dischargedOn: day, dischargeReason: why.slice(0, 512) || null, dischargedById: (_b = actor == null ? void 0 : actor.id) != null ? _b : null }).where(eq(member.id, memberId));
  const coming = (await db.select({ id: mission.id }).from(mission).where(gt(mission.startsAt, now))).map((x) => x.id);
  if (coming.length) {
    await db.delete(slotAssignment).where(and(eq(slotAssignment.memberId, memberId), inArray(slotAssignment.missionId, coming)));
    await db.delete(signup).where(and(eq(signup.memberId, memberId), inArray(signup.missionId, coming)));
    const groups = (await db.select({ id: slotGroup.id }).from(slotGroup).where(inArray(slotGroup.missionId, coming))).map((g) => g.id);
    if (groups.length) await db.update(slot).set({ fixedMemberId: null }).where(and(eq(slot.fixedMemberId, memberId), inArray(slot.groupId, groups)));
  }
  const by = (_d = (_c = opts.by) != null ? _c : actor == null ? void 0 : actor.callsign) != null ? _d : "System";
  await logRecord(db, memberId, "ENTLASSUNG", `Entlassung${why ? ` \u2013 ${why}` : ""} \xB7 durch ${by}`, actor, day);
  if (actor) await db.insert(auditLog).values({ actorId: actor.id, action: "member.discharge", entity: "member", entityId: String(memberId), data: { why } });
  return true;
}
async function reinstateMember(db, actor, memberId, by) {
  var _a;
  const m = await requireMember(db, memberId);
  if (!m.dischargedOn) return false;
  await db.update(member).set({ dischargedOn: null, dischargeReason: null, dischargedById: null }).where(eq(member.id, memberId));
  await logRecord(db, memberId, "WIEDERAUFNAHME", `Wiederaufnahme nach Entlassung \xB7 durch ${(_a = by != null ? by : actor == null ? void 0 : actor.callsign) != null ? _a : "System"}`, actor);
  if (actor) await db.insert(auditLog).values({ actorId: actor.id, action: "member.reinstate", entity: "member", entityId: String(memberId), data: {} });
  return true;
}
async function fixRecord(db, actor, memberId, recordId, input) {
  var _a, _b, _c;
  if (ownDossierLocked(actor.id === memberId, actor.isSuperuser)) throw new ServiceError("Die eigene Dienstakte kann man nicht korrigieren.", 403);
  const [r] = await db.select().from(recordEntry).where(and(eq(recordEntry.id, recordId), eq(recordEntry.memberId, memberId)));
  if (!r) throw new ServiceError("Eintrag nicht gefunden.", 404);
  const date = (_a = input.date) != null ? _a : r.date;
  const kind = (_b = input.kind) != null ? _b : r.kind;
  const text = ((_c = input.text) != null ? _c : r.text).trim();
  if (!parseIsoDate(date)) throw new ServiceError("Bitte ein g\xFCltiges Datum angeben.", 400);
  if (!EDITABLE_RECORD_KINDS.includes(kind)) throw new ServiceError("Diese Art kann man nicht w\xE4hlen.", 400);
  if (!text) throw new ServiceError("Der Text darf nicht leer sein. Zum Entfernen \u201EL\xF6schen\u201C nutzen.", 400);
  const ch = [];
  if (date !== r.date) ch.push(`Datum ${formatGermanDate(r.date)} \u2192 ${formatGermanDate(date)}`);
  if (kind !== r.kind) ch.push(`Art ${r.kind} \u2192 ${kind}`);
  if (text !== r.text) ch.push(`Text \u201E${r.text}\u201C \u2192 \u201E${text}\u201C`);
  if (!ch.length) return { changed: false };
  await db.update(recordEntry).set({ date, kind, text }).where(eq(recordEntry.id, recordId));
  await db.insert(recordFix).values({ memberId, recordEntryId: recordId, byId: actor.id, text: `Eintrag vom ${formatGermanDate(r.date)} ge\xE4ndert: ${ch.join("; ")}`.slice(0, 4e3) });
  return { changed: true };
}
async function deleteRecord(db, actor, memberId, recordId) {
  if (ownDossierLocked(actor.id === memberId, actor.isSuperuser)) throw new ServiceError("Die eigene Dienstakte kann man nicht korrigieren.", 403);
  const [r] = await db.select().from(recordEntry).where(and(eq(recordEntry.id, recordId), eq(recordEntry.memberId, memberId)));
  if (!r) throw new ServiceError("Eintrag nicht gefunden.", 404);
  await db.insert(recordFix).values({ memberId, recordEntryId: null, byId: actor.id, text: `Eintrag gel\xF6scht: ${formatGermanDate(r.date)} \xB7 ${r.kind} \xB7 \u201E${r.text}\u201C`.slice(0, 4e3) });
  await db.delete(recordEntry).where(eq(recordEntry.id, recordId));
}

export { EDITABLE_RECORD_KINDS as E, dossierAccess as a, deleteRecord as b, dischargeMember as d, fixRecord as f, logRecord as l, ownDossierLocked as o, reinstateMember as r };
//# sourceMappingURL=records.mjs.map
