/**
 * Entwürfe aus „Mission erstellen“: Der Assistent speichert seinen Stand automatisch, damit man die Seite verlassen
 * und später weitermachen kann (z. B. mehrere Missionen einer Kampagne vorplanen). Jeder Entwurf gehört genau einer
 * Person; andere sehen ihn nicht. Beim Veröffentlichen bzw. Einreichen wird er gelöscht. Ohne Nitro-Abhängigkeiten.
 */
import { and, count, desc, eq, schema as s } from '@eudef/db'
import type { EventType } from '@eudef/domain'
import { ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { deleteUploads } from './uploads.ts'

/** Obergrenze je Person, damit das automatische Speichern keine Tabelle füllt */
export const MAX_DRAFTS = 50

/** Assistenten-Stand; der Server prüft nur die Eckdaten für die Übersicht, der Rest wird erst beim Veröffentlichen geprüft */
export interface DraftData {
  details: { type: EventType, title: string, date: string, [k: string]: unknown }
  [k: string]: unknown
}

const notFound = () => new ServiceError('Entwurf nicht gefunden.', 404)

export async function listDrafts(db: Db, memberId: number) {
  return db.select({ id: s.missionDraft.id, title: s.missionDraft.title, day: s.missionDraft.day, type: s.missionDraft.type, createdAt: s.missionDraft.createdAt, updatedAt: s.missionDraft.updatedAt })
    .from(s.missionDraft).where(eq(s.missionDraft.memberId, memberId)).orderBy(desc(s.missionDraft.updatedAt), desc(s.missionDraft.id))
}

export async function getDraft(db: Db, memberId: number, id: number) {
  const [d] = await db.select().from(s.missionDraft).where(and(eq(s.missionDraft.id, id), eq(s.missionDraft.memberId, memberId)))
  if (!d) throw notFound()
  // Missionsbild (WUN-44) mit Adresse; ?v wechselt mit jedem neuen Bild
  const cover = d.coverUploadId ? `/api/mission-drafts/${d.id}/cover?v=${d.coverUploadId}` : null
  return { id: d.id, data: d.data as DraftData, updatedAt: d.updatedAt, cover }
}

const summary = (data: DraftData) => ({
  title: data.details.title.trim().slice(0, 255),
  day: /^\d{4}-\d{2}-\d{2}$/.test(data.details.date) ? data.details.date : '',
  type: data.details.type,
})

/** Neuer Entwurf (id null) oder bestehenden überschreiben */
export async function saveDraft(db: Db, memberId: number, id: number | null, data: DraftData) {
  if (id === null) {
    const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.missionDraft).where(eq(s.missionDraft.memberId, memberId))
    if (n >= MAX_DRAFTS) throw new ServiceError(`Du hast schon ${MAX_DRAFTS} Entwürfe. Lösche alte Entwürfe unter „Missionen“, um neue anzulegen.`, 409)
    const [r] = await db.insert(s.missionDraft).values({ memberId, data, ...summary(data) })
    return { id: r.insertId, updatedAt: new Date() }
  }
  const updatedAt = new Date()
  const [r] = await db.update(s.missionDraft).set({ data, ...summary(data), updatedAt })
    .where(and(eq(s.missionDraft.id, id), eq(s.missionDraft.memberId, memberId)))
  if (!r.affectedRows) throw notFound()
  return { id, updatedAt }
}

/** Kopie eines eigenen Entwurfs, z. B. für die nächste Mission einer Kampagne */
export async function copyDraft(db: Db, memberId: number, id: number) {
  const d = await getDraft(db, memberId, id)
  const data: DraftData = { ...d.data, details: { ...d.data.details, title: d.data.details.title ? `${d.data.details.title} (Kopie)` : '' } }
  return saveDraft(db, memberId, null, data)
}

/** Entwurf löschen; Briefing-Anlagen fallen per Cascade weg, ihre Dateien und das Missionsbild löschen wir gleich mit */
export async function deleteDraft(db: Db, memberId: number, id: number) {
  const uploads = await db.select({ id: s.missionDraftAttachment.uploadId }).from(s.missionDraftAttachment)
    .innerJoin(s.missionDraft, eq(s.missionDraft.id, s.missionDraftAttachment.draftId))
    .where(and(eq(s.missionDraftAttachment.draftId, id), eq(s.missionDraft.memberId, memberId)))
  const [cover] = await db.select({ id: s.missionDraft.coverUploadId }).from(s.missionDraft).where(and(eq(s.missionDraft.id, id), eq(s.missionDraft.memberId, memberId)))
  const [r] = await db.delete(s.missionDraft).where(and(eq(s.missionDraft.id, id), eq(s.missionDraft.memberId, memberId)))
  await deleteUploads(db, [...uploads.map(u => u.id), cover?.id])
  return r.affectedRows > 0
}
