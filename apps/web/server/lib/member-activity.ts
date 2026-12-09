/**
 * Inaktive Mitglieder (Recht „Inaktive anschreiben & als aktiv markieren“): Liste der Inaktiven für die Mitgliederliste,
 * Discord-Nachricht nach Vorlage `person.inactive` (einzeln oder an mehrere) und „Als aktiv markieren“ (Zuletzt aktiv =
 * heute) und Ausklammern (bleibt inaktiv, zählt aber nicht als „Inaktiv“). Alles landet im audit_log (`member.activity.contact`, `member.activity.mark`); daraus kommt „zuletzt
 * angeschrieben“ bzw. „von Hand markiert“.
 */
import { and, desc, eq, inArray, schema as s } from '@eudef/db'
import { discordIdOfMember, loadMessageConfigs, sendPersonal, siteUrlFromEnv } from './discord-messages.ts'
import { loadStoredSettings } from './discord-settings.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { type Db, type LastActiveVia, loadPeople, loadPerson, today } from './people.ts'

export const ACTIVITY_CONTACT = 'member.activity.contact'
export const ACTIVITY_MARK = 'member.activity.mark'
export const ACTIVITY_EXEMPT = 'member.activity.exempt'

export interface ActivityNote { at: Date, by: string | null }

/** Tage zwischen zwei Kalendertagen "YYYY-MM-DD" */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

/** Letzter Eintrag je Person für eine Aktion aus dem audit_log */
export async function lastActivityNotes(db: Db, action: string, memberIds: number[]): Promise<Map<number, ActivityNote>> {
  const out = new Map<number, ActivityNote>()
  if (!memberIds.length) return out
  const rows = await db.select({ entityId: s.auditLog.entityId, at: s.auditLog.at, by: s.member.callsign }).from(s.auditLog)
    .leftJoin(s.member, eq(s.member.id, s.auditLog.actorId))
    .where(and(eq(s.auditLog.action, action), eq(s.auditLog.entity, 'member'), inArray(s.auditLog.entityId, memberIds.map(String))))
    .orderBy(desc(s.auditLog.at), desc(s.auditLog.id))
  for (const r of rows) {
    const id = Number(r.entityId)
    if (!out.has(id)) out.set(id, { at: r.at, by: r.by })
  }
  return out
}

/** Vorlage und ob sie gerade rausgehen kann (Bot an, Nachricht an) */
async function templateState(db: Db) {
  const [st, configs] = await Promise.all([loadStoredSettings(db), loadMessageConfigs(db)])
  const c = configs['person.inactive']
  return {
    botEnabled: st.enabled,
    enabled: c.enabled,
    format: c.format,
    delivery: c.delivery,
    text: c.text,
  }
}

/** Arbeitsbereich „Inaktive“ in der Mitgliederliste */
export async function inactiveWork(db: Db, now = new Date()) {
  const day = today(now)
  const all = await loadPeople(db, { today: day })
  const people = all.filter(p => p.status === 'Inaktiv')
  const ids = people.map(p => p.id)
  const [contacts, links, template] = await Promise.all([
    lastActivityNotes(db, ACTIVITY_CONTACT, ids),
    ids.length
      ? db.select({ memberId: s.externalIdentity.memberId, confirmedAt: s.externalIdentity.confirmedAt }).from(s.externalIdentity)
          .where(and(eq(s.externalIdentity.provider, 'discord'), inArray(s.externalIdentity.memberId, ids)))
      : Promise.resolve([]),
    templateState(db),
  ])
  const linked = new Set(links.filter(l => l.confirmedAt).map(l => l.memberId))
  return {
    template,
    /** Ausgeklammerte, die sonst inaktiv wären (Filter „Ausgeklammert“ in der Liste) */
    exempted: all.filter(p => p.status === 'Ausgeklammert').length,
    members: people
      .map(p => ({
        id: p.id,
        callsign: p.callsign,
        lastActiveOn: p.lastActiveOn,
        days: p.lastActiveOn ? daysBetween(p.lastActiveOn, day) : null,
        discord: linked.has(p.id),
        lastContact: contacts.get(p.id) ?? null,
      }))
      // Am längsten inaktiv zuerst, ohne Eintrag ganz oben
      .sort((a, b) => (a.lastActiveOn ?? '').localeCompare(b.lastActiveOn ?? '') || a.callsign.localeCompare(b.callsign, 'de')),
  }
}

/** Was das Profil zu „Zuletzt aktiv“ zeigt */
export async function activityInfo(db: Db, memberId: number, via: LastActiveVia | null, canManage: boolean) {
  const person = await loadPerson(db, memberId)
  const exemptBy = person?.activityExempt?.byId
    ? (await db.select({ callsign: s.member.callsign }).from(s.member).where(eq(s.member.id, person.activityExempt.byId)))[0]?.callsign ?? null
    : null
  const [mark, contact, discordId] = await Promise.all([
    lastActivityNotes(db, ACTIVITY_MARK, [memberId]),
    canManage ? lastActivityNotes(db, ACTIVITY_CONTACT, [memberId]) : Promise.resolve(new Map<number, ActivityNote>()),
    canManage ? discordIdOfMember(db, memberId) : Promise.resolve(null),
  ])
  return {
    via,
    marked: mark.get(memberId) ?? null,
    lastContact: contact.get(memberId) ?? null,
    canManage,
    discord: !!discordId,
    // Grund und wer nur mit dem Recht; dass jemand ausgeklammert ist, zeigt der Status ohnehin allen
    exempt: person?.activityExempt ? { at: person.activityExempt.at, reason: canManage ? person.activityExempt.reason : '', by: canManage ? exemptBy : null } : null,
    template: canManage ? await templateState(db) : null,
  }
}

/** „Als aktiv markieren“: Zuletzt aktiv = heute */
export async function markActive(db: Db, actor: Actor, memberId: number, now = new Date()) {
  const person = await loadPerson(db, memberId)
  if (!person) throw new ServiceError('Mitglied nicht gefunden.', 404)
  if (person.dischargedOn) throw new ServiceError('Entlassene Mitglieder lassen sich nicht als aktiv markieren.')
  const day = today(now)
  await db.update(s.member).set({ lastActiveOn: day }).where(eq(s.member.id, memberId))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: ACTIVITY_MARK, entity: 'member', entityId: String(memberId), data: { before: person.lastActiveOn, after: day } })
  return { lastActiveOn: day }
}

/** Ausklammern (mit Grund) oder wieder einbeziehen */
export async function setActivityExempt(db: Db, actor: Actor, memberId: number, exempt: boolean, reason: string, now = new Date()) {
  const person = await loadPerson(db, memberId)
  if (!person) throw new ServiceError('Mitglied nicht gefunden.', 404)
  if (exempt && person.dischargedOn) throw new ServiceError('Entlassene Mitglieder lassen sich nicht ausklammern.')
  const text = reason.trim()
  await db.update(s.member).set(exempt
    ? { activityExemptAt: now, activityExemptReason: text, activityExemptById: actor.id }
    : { activityExemptAt: null, activityExemptReason: '', activityExemptById: null }).where(eq(s.member.id, memberId))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: ACTIVITY_EXEMPT, entity: 'member', entityId: String(memberId), data: { exempt, reason: exempt ? text : person.activityExempt?.reason ?? null } })
  return { exempt }
}

/**
 * Discord-Nachricht „Inaktive anschreiben“ an eine oder mehrere Personen. Ohne bestätigtes Discord-Konto wird die Person
 * übersprungen. Geht über die Outbox; ein Discord-Ausfall verliert nichts.
 */
export async function contactInactive(db: Db, actor: Actor, memberIds: number[], zusatz: string, now = new Date()) {
  const template = await templateState(db)
  if (!template.botEnabled) throw new ServiceError('Der Discord-Bot ist ausgeschaltet (Adminpanel › Verbindungen › Discord).')
  if (!template.enabled) throw new ServiceError('Die Nachricht „Inaktive anschreiben“ ist ausgeschaltet (Adminpanel › Verbindungen › Discord › Nachrichten).')
  const unique = [...new Set(memberIds)]
  if (!unique.length) throw new ServiceError('Niemand ausgewählt.')
  const day = today(now)
  const people = await loadPeople(db, { ids: unique, today: day })
  if (people.length !== unique.length) throw new ServiceError('Mitglied nicht gefunden.', 404)
  const link = siteUrlFromEnv() ? `${siteUrlFromEnv().replace(/\/$/, '')}/portal/missionen` : ''
  const sent: string[] = []
  const skipped: string[] = []
  for (const p of people.sort((a, b) => a.callsign.localeCompare(b.callsign, 'de'))) {
    if (p.dischargedOn || p.activityExempt) {
      skipped.push(p.callsign)
      continue
    }
    const discordId = await discordIdOfMember(db, p.id)
    const ok = discordId && await sendPersonal(db, 'person.inactive', { discordId }, {
      name: p.callsign,
      zuletzt: p.lastActiveOn ? p.lastActiveOn.split('-').reverse().join('.') : 'nie',
      tage: p.lastActiveOn ? String(daysBetween(p.lastActiveOn, day)) : '',
      zusatz: zusatz.trim(),
      von: actor.callsign,
      link,
    }, now)
    if (!ok) {
      skipped.push(p.callsign)
      continue
    }
    await db.insert(s.auditLog).values({ actorId: actor.id, action: ACTIVITY_CONTACT, entity: 'member', entityId: String(p.id), data: { zusatz: zusatz.trim() || null } })
    sent.push(p.callsign)
  }
  return { sent, skipped }
}
