import { eI as today, eq as loadPeople, K as externalIdentity, m0 as loadPerson, F as ServiceError, aj as member, L as auditLog, m1 as discordIdOfMember, m2 as siteUrlFromEnv, m3 as sendPersonal, bF as loadStoredSettings, cP as loadMessageConfigs } from '../nitro/nitro.mjs';
import { and, eq, inArray, desc } from 'drizzle-orm';

const ACTIVITY_CONTACT = "member.activity.contact";
const ACTIVITY_MARK = "member.activity.mark";
const ACTIVITY_EXEMPT = "member.activity.exempt";
function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
}
async function lastActivityNotes(db, action, memberIds) {
  const out = /* @__PURE__ */ new Map();
  if (!memberIds.length) return out;
  const rows = await db.select({ entityId: auditLog.entityId, at: auditLog.at, by: member.callsign }).from(auditLog).leftJoin(member, eq(member.id, auditLog.actorId)).where(and(eq(auditLog.action, action), eq(auditLog.entity, "member"), inArray(auditLog.entityId, memberIds.map(String)))).orderBy(desc(auditLog.at), desc(auditLog.id));
  for (const r of rows) {
    const id = Number(r.entityId);
    if (!out.has(id)) out.set(id, { at: r.at, by: r.by });
  }
  return out;
}
async function templateState(db) {
  const [st, configs] = await Promise.all([loadStoredSettings(db), loadMessageConfigs(db)]);
  const c = configs["person.inactive"];
  return {
    botEnabled: st.enabled,
    enabled: c.enabled,
    format: c.format,
    delivery: c.delivery,
    text: c.text
  };
}
async function inactiveWork(db, now = /* @__PURE__ */ new Date()) {
  const day = today(now);
  const all = await loadPeople(db, { today: day });
  const people = all.filter((p) => p.status === "Inaktiv");
  const ids = people.map((p) => p.id);
  const [contacts, links, template] = await Promise.all([
    lastActivityNotes(db, ACTIVITY_CONTACT, ids),
    ids.length ? db.select({ memberId: externalIdentity.memberId, confirmedAt: externalIdentity.confirmedAt }).from(externalIdentity).where(and(eq(externalIdentity.provider, "discord"), inArray(externalIdentity.memberId, ids))) : Promise.resolve([]),
    templateState(db)
  ]);
  const linked = new Set(links.filter((l) => l.confirmedAt).map((l) => l.memberId));
  return {
    template,
    /** Ausgeklammerte, die sonst inaktiv wären (Filter „Ausgeklammert“ in der Liste) */
    exempted: all.filter((p) => p.status === "Ausgeklammert").length,
    members: people.map((p) => {
      var _a;
      return {
        id: p.id,
        callsign: p.callsign,
        lastActiveOn: p.lastActiveOn,
        days: p.lastActiveOn ? daysBetween(p.lastActiveOn, day) : null,
        discord: linked.has(p.id),
        lastContact: (_a = contacts.get(p.id)) != null ? _a : null
      };
    }).sort((a, b) => {
      var _a, _b;
      return ((_a = a.lastActiveOn) != null ? _a : "").localeCompare((_b = b.lastActiveOn) != null ? _b : "") || a.callsign.localeCompare(b.callsign, "de");
    })
  };
}
async function activityInfo(db, memberId, via, canManage) {
  var _a, _b, _c, _d, _e;
  const person = await loadPerson(db, memberId);
  const exemptBy = ((_a = person == null ? void 0 : person.activityExempt) == null ? void 0 : _a.byId) ? (_c = (_b = (await db.select({ callsign: member.callsign }).from(member).where(eq(member.id, person.activityExempt.byId)))[0]) == null ? void 0 : _b.callsign) != null ? _c : null : null;
  const [mark, contact, discordId] = await Promise.all([
    lastActivityNotes(db, ACTIVITY_MARK, [memberId]),
    canManage ? lastActivityNotes(db, ACTIVITY_CONTACT, [memberId]) : Promise.resolve(/* @__PURE__ */ new Map()),
    canManage ? discordIdOfMember(db, memberId) : Promise.resolve(null)
  ]);
  return {
    via,
    marked: (_d = mark.get(memberId)) != null ? _d : null,
    lastContact: (_e = contact.get(memberId)) != null ? _e : null,
    canManage,
    discord: !!discordId,
    // Grund und wer nur mit dem Recht; dass jemand ausgeklammert ist, zeigt der Status ohnehin allen
    exempt: (person == null ? void 0 : person.activityExempt) ? { at: person.activityExempt.at, reason: canManage ? person.activityExempt.reason : "", by: canManage ? exemptBy : null } : null,
    template: canManage ? await templateState(db) : null
  };
}
async function markActive(db, actor, memberId, now = /* @__PURE__ */ new Date()) {
  const person = await loadPerson(db, memberId);
  if (!person) throw new ServiceError("Mitglied nicht gefunden.", 404);
  if (person.dischargedOn) throw new ServiceError("Entlassene Mitglieder lassen sich nicht als aktiv markieren.");
  const day = today(now);
  await db.update(member).set({ lastActiveOn: day }).where(eq(member.id, memberId));
  await db.insert(auditLog).values({ actorId: actor.id, action: ACTIVITY_MARK, entity: "member", entityId: String(memberId), data: { before: person.lastActiveOn, after: day } });
  return { lastActiveOn: day };
}
async function setActivityExempt(db, actor, memberId, exempt, reason, now = /* @__PURE__ */ new Date()) {
  var _a, _b;
  const person = await loadPerson(db, memberId);
  if (!person) throw new ServiceError("Mitglied nicht gefunden.", 404);
  if (exempt && person.dischargedOn) throw new ServiceError("Entlassene Mitglieder lassen sich nicht ausklammern.");
  const text = reason.trim();
  await db.update(member).set(exempt ? { activityExemptAt: now, activityExemptReason: text, activityExemptById: actor.id } : { activityExemptAt: null, activityExemptReason: "", activityExemptById: null }).where(eq(member.id, memberId));
  await db.insert(auditLog).values({ actorId: actor.id, action: ACTIVITY_EXEMPT, entity: "member", entityId: String(memberId), data: { exempt, reason: exempt ? text : (_b = (_a = person.activityExempt) == null ? void 0 : _a.reason) != null ? _b : null } });
  return { exempt };
}
async function contactInactive(db, actor, memberIds, zusatz, now = /* @__PURE__ */ new Date()) {
  const template = await templateState(db);
  if (!template.botEnabled) throw new ServiceError("Der Discord-Bot ist ausgeschaltet (Adminpanel \u203A Verbindungen \u203A Discord).");
  if (!template.enabled) throw new ServiceError("Die Nachricht \u201EInaktive anschreiben\u201C ist ausgeschaltet (Adminpanel \u203A Verbindungen \u203A Discord \u203A Nachrichten).");
  const unique = [...new Set(memberIds)];
  if (!unique.length) throw new ServiceError("Niemand ausgew\xE4hlt.");
  const day = today(now);
  const people = await loadPeople(db, { ids: unique, today: day });
  if (people.length !== unique.length) throw new ServiceError("Mitglied nicht gefunden.", 404);
  const link = siteUrlFromEnv() ? `${siteUrlFromEnv().replace(/\/$/, "")}/portal/missionen` : "";
  const sent = [];
  const skipped = [];
  for (const p of people.sort((a, b) => a.callsign.localeCompare(b.callsign, "de"))) {
    if (p.dischargedOn || p.activityExempt) {
      skipped.push(p.callsign);
      continue;
    }
    const discordId = await discordIdOfMember(db, p.id);
    const ok = discordId && await sendPersonal(db, "person.inactive", { discordId }, {
      name: p.callsign,
      zuletzt: p.lastActiveOn ? p.lastActiveOn.split("-").reverse().join(".") : "nie",
      tage: p.lastActiveOn ? String(daysBetween(p.lastActiveOn, day)) : "",
      zusatz: zusatz.trim(),
      von: actor.callsign,
      link
    }, now);
    if (!ok) {
      skipped.push(p.callsign);
      continue;
    }
    await db.insert(auditLog).values({ actorId: actor.id, action: ACTIVITY_CONTACT, entity: "member", entityId: String(p.id), data: { zusatz: zusatz.trim() || null } });
    sent.push(p.callsign);
  }
  return { sent, skipped };
}

export { activityInfo as a, contactInactive as c, inactiveWork as i, markActive as m, setActivityExempt as s };
//# sourceMappingURL=member-activity.mjs.map
