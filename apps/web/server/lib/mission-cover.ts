/**
 * Eigenes Missionsbild (WUN-44): ersetzt überall das Kartenbild (Dashboard „Nächster Einsatz“, Missionsliste,
 * Missionsseite, Vergangene Einsätze, Gastansicht, Discord). Ohne eigenes Bild bleibt es beim Kartenbild aus dem
 * Katalog bzw. beim erzeugten Kartenmotiv. Setzen dürfen alle, die das Briefing bearbeiten; beim Erstellen hängt
 * das Bild am eigenen Entwurf und geht beim Veröffentlichen an die Mission.
 */
import { and, eq, schema as s, type Database } from '@eudef/db'
import { checkImage, requireBriefingEdit } from './briefing-attachments.ts'
import { ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { deleteUploads, loadUpload, storeUpload } from './uploads.ts'

interface Viewer { id: number, permissions: readonly string[] }

/** Adresse des Missionsbilds; die Upload-ID im Query sorgt dafür, dass ein neues Bild nicht aus dem Cache kommt */
export const coverUrl = (missionId: number, uploadId: number) => `/api/missions/${missionId}/cover?v=${uploadId}`

/** Bild für Karten und Köpfe: eigenes Missionsbild vor Kartenbild */
export function missionImage(missionId: number, coverUploadId: number | null | undefined, mapImage: string | null | undefined): string | null {
  return coverUploadId ? coverUrl(missionId, coverUploadId) : mapImage ?? null
}

/** Missionsbild setzen (base64) oder entfernen (null); liefert die neue Adresse */
export async function setMissionCover(db: Database, v: Viewer, missionId: number, base64: string | null) {
  await requireBriefingEdit(db, v, missionId)
  const img = base64 === null ? null : checkImage(base64)
  const [cur] = await db.select({ old: s.mission.coverUploadId }).from(s.mission).where(eq(s.mission.id, missionId))
  const uploadId = await db.transaction(async (tx) => {
    const id = img ? await storeUpload(tx, { kind: 'mission_cover', mime: img.mime, data: img.buf, uploadedById: v.id }) : null
    await tx.update(s.mission).set({ coverUploadId: id }).where(eq(s.mission.id, missionId))
    await deleteUploads(tx, [cur?.old])
    return id
  })
  return { image: uploadId ? coverUrl(missionId, uploadId) : null }
}

/** Auslieferung: veröffentlichte und beendete Missionen öffentlich (Gastansicht, Discord), sonst nur für Mitglieder */
export async function loadMissionCover(db: Db, missionId: number) {
  const [m] = await db.select({ uploadId: s.mission.coverUploadId, status: s.mission.status }).from(s.mission).where(eq(s.mission.id, missionId))
  const file = await loadUpload(db, m?.uploadId, 'mission_cover')
  return m && file ? { ...file, public: m.status === 'published' || m.status === 'ended' } : null
}

/* Entwurf (nur die eigene Person, fremde → 404) */
async function ownDraft(db: Db, memberId: number, draftId: number) {
  const [d] = await db.select({ id: s.missionDraft.id, cover: s.missionDraft.coverUploadId }).from(s.missionDraft)
    .where(and(eq(s.missionDraft.id, draftId), eq(s.missionDraft.memberId, memberId)))
  if (!d) throw new ServiceError('Entwurf nicht gefunden.', 404)
  return d
}

export const draftCoverUrl = (draftId: number, uploadId: number) => `/api/mission-drafts/${draftId}/cover?v=${uploadId}`

export async function setDraftCover(db: Database, memberId: number, draftId: number, base64: string | null) {
  const d = await ownDraft(db, memberId, draftId)
  const img = base64 === null ? null : checkImage(base64)
  const uploadId = await db.transaction(async (tx) => {
    const id = img ? await storeUpload(tx, { kind: 'mission_cover', mime: img.mime, data: img.buf, uploadedById: memberId }) : null
    await tx.update(s.missionDraft).set({ coverUploadId: id }).where(eq(s.missionDraft.id, draftId))
    await deleteUploads(tx, [d.cover])
    return id
  })
  return { image: uploadId ? draftCoverUrl(draftId, uploadId) : null }
}

export async function loadDraftCover(db: Db, memberId: number, draftId: number) {
  const [d] = await db.select({ uploadId: s.missionDraft.coverUploadId }).from(s.missionDraft)
    .where(and(eq(s.missionDraft.id, draftId), eq(s.missionDraft.memberId, memberId)))
  return loadUpload(db, d?.uploadId, 'mission_cover')
}

/** Nach dem Veröffentlichen: Missionsbild des Entwurfs übernehmen (ersetzt ein vorhandenes der Mission) */
export async function adoptDraftCover(db: Database, memberId: number, draftId: number, missionId: number) {
  const [d] = await db.select({ cover: s.missionDraft.coverUploadId }).from(s.missionDraft)
    .where(and(eq(s.missionDraft.id, draftId), eq(s.missionDraft.memberId, memberId)))
  if (!d?.cover) return false
  await db.transaction(async (tx) => {
    const [m] = await tx.select({ old: s.mission.coverUploadId }).from(s.mission).where(eq(s.mission.id, missionId))
    await tx.update(s.missionDraft).set({ coverUploadId: null }).where(eq(s.missionDraft.id, draftId))
    await tx.update(s.mission).set({ coverUploadId: d.cover }).where(eq(s.mission.id, missionId))
    await deleteUploads(tx, [m?.old])
  })
  return true
}
