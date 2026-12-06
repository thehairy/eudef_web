/**
 * Dienstakte (DO-11 bis DO-14, DO-20, MG-10, MG-11): Einträge, Korrekturen mit Protokoll, Entlassung und
 * Wiederaufnahme. Korrekturen ändern keine Ränge, Laufbahnen oder Stunden.
 */
import { and, eq, gt, inArray, schema as s } from '@eudef/db'
import { formatGermanDate, ownDossierLocked, parseIsoDate } from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import { type Db, today } from './people.ts'

export type RecordKind = (typeof s.RECORD_KINDS)[number]

/** Arten, die man beim Korrigieren wählen kann (Einsatz und Fehlen kommen aus den Events) */
export const EDITABLE_RECORD_KINDS: RecordKind[] = ['EINTRITT', 'BEFÖRDERUNG', 'DEGRADIERUNG', 'LAUFBAHN', 'DIENSTPOSTEN', 'DISCORD', 'SANKTION', 'ENTLASSUNG', 'WIEDERAUFNAHME', 'QUALIFIKATION', 'KORREKTUR', 'SONSTIGES']

/** Akteneintrag; `operationId` bindet ihn an ein Event, dann fällt er mit dem Löschen des Events weg */
export async function logRecord(db: Db, memberId: number, kind: RecordKind, text: string, by: Actor | { id: null, callsign: string } | null, date?: string, operationId?: number | null) {
  await db.insert(s.recordEntry).values({ memberId, date: date ?? today(), kind, text: text.slice(0, 4000), byId: by?.id ?? null, byName: by?.callsign ?? '', operationId: operationId ?? null })
}

async function requireMember(db: Db, memberId: number) {
  const [m] = await db.select({ id: s.member.id, callsign: s.member.callsign, dischargedOn: s.member.dischargedOn }).from(s.member)
    .where(and(eq(s.member.id, memberId), eq(s.member.kind, 'person')))
  if (!m) throw new ServiceError('Mitglied nicht gefunden.', 404)
  return m
}

/**
 * Entlassung (MG-10): markiert entlassen, trägt aus allen kommenden Missionen aus (Slot und Rückmeldung) und sperrt
 * damit den Zugang (die Anmeldung prüft die Akte bei jeder Anfrage). Akteneintrag ENTLASSUNG.
 */
export async function dischargeMember(db: Db, actor: Actor | null, memberId: number, why: string, opts: { date?: string, by?: string } = {}, now = new Date()) {
  const m = await requireMember(db, memberId)
  if (m.dischargedOn) return false
  const day = opts.date ?? today(now)
  await db.update(s.member).set({ dischargedOn: day, dischargeReason: why.slice(0, 512) || null, dischargedById: actor?.id ?? null }).where(eq(s.member.id, memberId))
  const coming = (await db.select({ id: s.mission.id }).from(s.mission).where(gt(s.mission.startsAt, now))).map(x => x.id)
  if (coming.length) {
    await db.delete(s.slotAssignment).where(and(eq(s.slotAssignment.memberId, memberId), inArray(s.slotAssignment.missionId, coming)))
    await db.delete(s.signup).where(and(eq(s.signup.memberId, memberId), inArray(s.signup.missionId, coming)))
    // Feste Slots der Person werden wieder normale Slots
    const groups = (await db.select({ id: s.slotGroup.id }).from(s.slotGroup).where(inArray(s.slotGroup.missionId, coming))).map(g => g.id)
    if (groups.length) await db.update(s.slot).set({ fixedMemberId: null }).where(and(eq(s.slot.fixedMemberId, memberId), inArray(s.slot.groupId, groups)))
  }
  const by = opts.by ?? actor?.callsign ?? 'System'
  await logRecord(db, memberId, 'ENTLASSUNG', `Entlassung${why ? ` – ${why}` : ''} · durch ${by}`, actor, day)
  if (actor) await db.insert(s.auditLog).values({ actorId: actor.id, action: 'member.discharge', entity: 'member', entityId: String(memberId), data: { why } })
  return true
}

/** Wiederaufnahme nach Entlassung (MG-11) */
export async function reinstateMember(db: Db, actor: Actor | null, memberId: number, by?: string) {
  const m = await requireMember(db, memberId)
  if (!m.dischargedOn) return false
  await db.update(s.member).set({ dischargedOn: null, dischargeReason: null, dischargedById: null }).where(eq(s.member.id, memberId))
  await logRecord(db, memberId, 'WIEDERAUFNAHME', `Wiederaufnahme nach Entlassung · durch ${by ?? actor?.callsign ?? 'System'}`, actor)
  if (actor) await db.insert(s.auditLog).values({ actorId: actor.id, action: 'member.reinstate', entity: 'member', entityId: String(memberId), data: {} })
  return true
}

/* ------------------------------------------------------------------ Korrigieren (DO-12, DO-13) */

export interface RecordFixInput {
  date?: string
  kind?: RecordKind
  text?: string
}

/** Eintrag korrigieren: Datum, Art, Text. Korrekturprotokoll mit altem und neuem Stand. */
export async function fixRecord(db: Db, actor: Actor, memberId: number, recordId: number, input: RecordFixInput) {
  if (ownDossierLocked(actor.id === memberId, actor.isSuperuser)) throw new ServiceError('Die eigene Dienstakte kann man nicht korrigieren.', 403)
  const [r] = await db.select().from(s.recordEntry).where(and(eq(s.recordEntry.id, recordId), eq(s.recordEntry.memberId, memberId)))
  if (!r) throw new ServiceError('Eintrag nicht gefunden.', 404)
  const date = input.date ?? r.date
  const kind = input.kind ?? r.kind
  const text = (input.text ?? r.text).trim()
  if (!parseIsoDate(date)) throw new ServiceError('Bitte ein gültiges Datum angeben.', 400)
  if (!EDITABLE_RECORD_KINDS.includes(kind)) throw new ServiceError('Diese Art kann man nicht wählen.', 400)
  if (!text) throw new ServiceError('Der Text darf nicht leer sein. Zum Entfernen „Löschen“ nutzen.', 400)
  const ch: string[] = []
  if (date !== r.date) ch.push(`Datum ${formatGermanDate(r.date)} → ${formatGermanDate(date)}`)
  if (kind !== r.kind) ch.push(`Art ${r.kind} → ${kind}`)
  if (text !== r.text) ch.push(`Text „${r.text}“ → „${text}“`)
  if (!ch.length) return { changed: false }
  await db.update(s.recordEntry).set({ date, kind, text }).where(eq(s.recordEntry.id, recordId))
  await db.insert(s.recordFix).values({ memberId, recordEntryId: recordId, byId: actor.id, text: `Eintrag vom ${formatGermanDate(r.date)} geändert: ${ch.join('; ')}`.slice(0, 4000) })
  return { changed: true }
}

export async function deleteRecord(db: Db, actor: Actor, memberId: number, recordId: number) {
  if (ownDossierLocked(actor.id === memberId, actor.isSuperuser)) throw new ServiceError('Die eigene Dienstakte kann man nicht korrigieren.', 403)
  const [r] = await db.select().from(s.recordEntry).where(and(eq(s.recordEntry.id, recordId), eq(s.recordEntry.memberId, memberId)))
  if (!r) throw new ServiceError('Eintrag nicht gefunden.', 404)
  await db.insert(s.recordFix).values({ memberId, recordEntryId: null, byId: actor.id, text: `Eintrag gelöscht: ${formatGermanDate(r.date)} · ${r.kind} · „${r.text}“`.slice(0, 4000) })
  await db.delete(s.recordEntry).where(eq(s.recordEntry.id, recordId))
}
