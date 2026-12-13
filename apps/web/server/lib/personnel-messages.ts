/**
 * Discord-Nachrichten zu Personalereignissen (Adminpanel → Discord → Nachrichten, Gruppen „Personal“ und „Persönlich“):
 * Aufnahme, OE-Wechsel, Laufbahn/Dienstposten, Slotfreigaben, Sanktionen, Zeitgutschrift, Urlaub, Reserve.
 * Alles geht über die Outbox (sendPersonal), ein Discord-Ausfall lässt die Aktion im Portal nie scheitern.
 * Ankündigungen (personnel.*) gehen ohne eigenen Channel in den Channel der Personalankündigung.
 */
import { and, eq, isNull, schema as s } from '@eudef/db'
import { discordIdOfMember, sendPersonal } from './discord-messages.ts'
import { loadStoredSettings } from './discord-settings.ts'
import type { Db } from './people.ts'

async function callsignOf(db: Db, memberId: number): Promise<string> {
  const [m] = await db.select({ callsign: s.member.callsign }).from(s.member).where(eq(s.member.id, memberId))
  return m?.callsign ?? ''
}

/** Ankündigung im Personal-Channel (bzw. im Channel der Nachricht) oder als Direktnachricht; nur bei eingeschaltetem Bot */
export async function announcePersonnel(db: Db, key: 'personnel.takeover' | 'personnel.unit' | 'personnel.career' | 'personnel.unlock' | 'personnel.unlockRule', memberId: number, vars: Record<string, string>, now = new Date()) {
  const st = await loadStoredSettings(db)
  if (!st.enabled) return false
  return sendPersonal(db, key, { discordId: await discordIdOfMember(db, memberId), fallbackChannelId: st.personnel.channelId, announce: true }, { name: await callsignOf(db, memberId), ...vars }, now)
}

/** Persönliche Nachricht an ein Mitglied (Direktnachricht oder Channel mit Erwähnung) */
export async function notifyPerson(db: Db, key: 'person.specialTime' | 'person.leave' | 'person.reserve' | 'person.sanction' | 'person.shop', memberId: number, vars: Record<string, string>, now = new Date()) {
  const st = await loadStoredSettings(db)
  if (!st.enabled) return false
  return sendPersonal(db, key, { discordId: await discordIdOfMember(db, memberId) }, { name: await callsignOf(db, memberId), ...vars }, now)
}

/* ------------------------------------------------------------------ Sanktionen */

export interface SanctionPayload {
  memberId: number
  recordId: number
}

/**
 * Sanktion als Nachricht vormerken. Von Hand: sofort. Automatisch: Wartezeit `delayDays` ab Einsatzende (der AAR steht
 * dann schon, sonst gäbe es den Eintrag nicht). Gebaut wird die Nachricht erst beim Versand (outbox.ts), damit eine
 * vorher zurückgenommene Sanktion nicht mehr rausgeht.
 */
export async function queueSanctionMessage(db: Db, p: SanctionPayload & { auto: boolean, eventEnd?: Date | null }, now = new Date()) {
  const { messageConfig } = await import('./discord-messages.ts')
  const c = await messageConfig(db, 'person.sanction')
  const st = await loadStoredSettings(db)
  if (!c || !st.enabled) return false
  const due = p.auto && p.eventEnd ? new Date(Math.max(now.getTime(), p.eventEnd.getTime() + c.delayDays * 86_400_000)) : now
  await db.insert(s.outbox).values({ kind: 'discord.sanction', payload: { memberId: p.memberId, recordId: p.recordId } as unknown as Record<string, unknown>, runAfter: due, createdAt: due })
  return true
}

/** Fällige Sanktions-Nachricht bauen und zustellen; zurückgenommen = nichts */
export async function deliverSanctionMessage(db: Db, p: SanctionPayload, now = new Date()): Promise<'sent' | 'revoked' | 'off'> {
  const [rec] = await db.select({ id: s.offenseRecord.id, stage: s.offenseRecord.stage, byId: s.offenseRecord.byId, byName: s.offenseRecord.byName, offense: s.offense.name })
    .from(s.offenseRecord).innerJoin(s.offense, eq(s.offense.id, s.offenseRecord.offenseId))
    .where(and(eq(s.offenseRecord.id, p.recordId), eq(s.offenseRecord.memberId, p.memberId), isNull(s.offenseRecord.revokedAt)))
  if (!rec) return 'revoked'
  const { offenseMessageOf } = await import('./sanctions.ts')
  const mitteilung = await offenseMessageOf(db, p.memberId, p.recordId)
  const ok = await sendPersonal(db, 'person.sanction', { discordId: await discordIdOfMember(db, p.memberId) }, {
    name: await callsignOf(db, p.memberId),
    mitteilung,
    vergehen: rec.offense,
    stufe: String(rec.stage),
    art: rec.byId ? `durch ${rec.byName}` : 'automatisch',
  }, now)
  return ok ? 'sent' : 'off'
}
