/**
 * Briefing-Anlagen (ME-33): Lagekarte oder Operationsskizze als Bild. In der Demo nur ein Platzhalter.
 * Hochladen und Entfernen dürfen alle, die das Briefing bearbeiten (Zeus, Missionsbauer, „Alle Missionen verwalten“,
 * nach dem Einsatz „Events nachbearbeiten“). Sehen dürfen alle Mitglieder.
 */
import { and, asc, count, eq, schema as s, type Database } from '@eudef/db'
import { canManageMission } from './mission-data.ts'
import { ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { deleteUploads, loadUpload, storeUpload } from './uploads.ts'

export const ATTACHMENT_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export const ATTACHMENT_MAX_BYTES = 3 * 1024 * 1024
export const ATTACHMENT_MAX_COUNT = 6

interface Viewer { id: number, permissions: readonly string[] }

/** Dateikopf prüfen, damit nur echte Bilder ausgeliefert werden (nicht nur der angegebene MIME-Typ) */
export function sniffImage(buf: Buffer): (typeof ATTACHMENT_TYPES)[number] | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'image/png'
  if (buf.length >= 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg'
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

async function requireBriefingEdit(db: Db, v: Viewer, missionId: number) {
  const [m] = await db.select({ id: s.mission.id, status: s.mission.status, builderId: s.mission.builderId }).from(s.mission).where(eq(s.mission.id, missionId))
  if (!m) throw new ServiceError('Mission nicht gefunden.', 404)
  const zeusIds = (await db.select({ id: s.missionZeus.memberId }).from(s.missionZeus).where(eq(s.missionZeus.missionId, missionId))).map(z => z.id)
  const may = canManageMission({ m: m as never, zeusIds }, { memberId: v.id, permissions: v.permissions })
    || (m.status === 'ended' && v.permissions.includes('event.edit'))
  if (!may) throw new ServiceError('Anlagen bearbeiten dürfen Zeus, Missionsbauer und „Alle Missionen verwalten“.', 403)
}

/** Anlagen einer Mission ohne Bilddaten, mit Adresse zum Laden */
export async function listAttachments(db: Db, missionId: number) {
  const rows = await db.select({ id: s.briefingAttachment.id, title: s.briefingAttachment.title, bytes: s.upload.bytes, createdAt: s.briefingAttachment.createdAt })
    .from(s.briefingAttachment).innerJoin(s.upload, eq(s.upload.id, s.briefingAttachment.uploadId)).where(eq(s.briefingAttachment.missionId, missionId)).orderBy(asc(s.briefingAttachment.sort), asc(s.briefingAttachment.id))
  return rows.map(r => ({ ...r, url: `/api/missions/${missionId}/attachments/${r.id}` }))
}

export async function addAttachment(db: Database, v: Viewer, missionId: number, input: { title: string, base64: string }) {
  await requireBriefingEdit(db, v, missionId)
  const buf = Buffer.from(input.base64, 'base64')
  if (!buf.length) throw new ServiceError('Bitte ein Bild wählen.', 400)
  if (buf.length > ATTACHMENT_MAX_BYTES) throw new ServiceError('Das Bild ist größer als 3 MB.', 400)
  const mime = sniffImage(buf)
  if (!mime) throw new ServiceError('Bitte ein Bild wählen (PNG, JPG oder WebP).', 400)
  const [n] = await db.select({ n: count() }).from(s.briefingAttachment).where(eq(s.briefingAttachment.missionId, missionId))
  if ((n?.n ?? 0) >= ATTACHMENT_MAX_COUNT) throw new ServiceError(`Höchstens ${ATTACHMENT_MAX_COUNT} Anlagen je Mission.`, 409)
  const title = input.title.trim().slice(0, 128) || 'Lagekarte'
  return db.transaction(async (tx) => {
    const uploadId = await storeUpload(tx, { kind: 'briefing', mime, data: buf, uploadedById: v.id })
    const [r] = await tx.insert(s.briefingAttachment).values({ missionId, title, uploadId, sort: n?.n ?? 0, uploadedById: v.id })
    return { id: r.insertId }
  })
}

export async function removeAttachment(db: Database, v: Viewer, missionId: number, attachmentId: number) {
  await requireBriefingEdit(db, v, missionId)
  const where = and(eq(s.briefingAttachment.id, attachmentId), eq(s.briefingAttachment.missionId, missionId))
  const [cur] = await db.select({ uploadId: s.briefingAttachment.uploadId }).from(s.briefingAttachment).where(where)
  if (!cur) throw new ServiceError('Anlage nicht gefunden.', 404)
  await db.delete(s.briefingAttachment).where(where)
  await deleteUploads(db, [cur.uploadId])
}

export async function loadAttachment(db: Db, missionId: number, attachmentId: number) {
  const [r] = await db.select({ uploadId: s.briefingAttachment.uploadId, title: s.briefingAttachment.title })
    .from(s.briefingAttachment).where(and(eq(s.briefingAttachment.id, attachmentId), eq(s.briefingAttachment.missionId, missionId)))
  const file = r ? await loadUpload(db, r.uploadId) : null
  return r && file ? { ...file, title: r.title } : null
}
