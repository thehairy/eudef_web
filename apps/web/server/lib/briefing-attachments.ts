/**
 * Briefing-Anlagen (ME-33): Lagekarte oder Operationsskizze als Bild, seit WUN-60 (Schalter briefing.reading) auch
 * Dokumente: PDF, Word, Excel, PowerPoint und OpenDocument. Hochladen und Entfernen dürfen alle, die das Briefing
 * bearbeiten (Zeus, Missionsbauer, „Alle Missionen verwalten“, nach dem Einsatz „Events nachbearbeiten“). Sehen dürfen alle Mitglieder.
 */
import { BRIEFING_DOC_MAX_BYTES, BRIEFING_IMAGE_MAX_BYTES, briefingFileName, briefingFileType } from '@eudef/domain'
import { and, asc, count, eq, schema as s, type Database } from '@eudef/db'
import { canManageMission } from './mission-data.ts'
import { ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { deleteUploads, loadUpload, storeUpload } from './uploads.ts'

export const ATTACHMENT_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export const ATTACHMENT_MAX_BYTES = BRIEFING_IMAGE_MAX_BYTES
export const ATTACHMENT_MAX_COUNT = 12

interface Viewer { id: number, permissions: readonly string[] }

/** Dateikopf prüfen, damit nur echte Bilder ausgeliefert werden (nicht nur der angegebene MIME-Typ) */
export function sniffImage(buf: Buffer): (typeof ATTACHMENT_TYPES)[number] | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'image/png'
  if (buf.length >= 3 && buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg'
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

const OLE = Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1])
const ODF_PREFIX = 'application/vnd.oasis.opendocument.'
const ODF_TYPES = ['text', 'spreadsheet', 'presentation']
/** Kennzeichnende Teile im ZIP-Verzeichnis eines Office-Dokuments (Namen stehen dort unkomprimiert) */
const OOXML: [string, string][] = [
  ['word/document.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['xl/workbook.xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['ppt/presentation.xml', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
]
const LEGACY: Record<string, string> = { doc: 'application/msword', xls: 'application/vnd.ms-excel', ppt: 'application/vnd.ms-powerpoint' }

/**
 * Typ einer Briefing-Datei am Inhalt erkennen. Bilder und PDF am Kopf, OpenDocument an der Datei „mimetype“ ganz vorn
 * im ZIP, Office (docx/xlsx/pptx) an seinen Hauptteilen. Alte Office-Dateien (doc/xls/ppt) teilen sich das OLE-Format;
 * dort entscheidet die Endung des Dateinamens. null = nicht erlaubt.
 */
export function sniffBriefingFile(buf: Buffer, name = ''): string | null {
  const img = sniffImage(buf)
  if (img) return img
  if (buf.length >= 6 && /^GIF8[79]a$/.test(buf.toString('ascii', 0, 6))) return 'image/gif'
  if (buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf'
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4B && buf[2] === 0x03 && buf[3] === 0x04) {
    if (buf.toString('ascii', 30, 38) === 'mimetype') {
      // Inhalt der Datei „mimetype“ (unkomprimiert); Vorlagen wie „text-template“ zählen nicht
      const head = buf.toString('ascii', 38, 38 + ODF_PREFIX.length + 14)
      const sub = ODF_TYPES.find(x => head.startsWith(`${ODF_PREFIX}${x}`) && !/[a-z-]/.test(head.charAt(ODF_PREFIX.length + x.length)))
      return sub ? `${ODF_PREFIX}${sub}` : null
    }
    if (!buf.includes('[Content_Types].xml')) return null
    return OOXML.find(([part]) => buf.includes(part))?.[1] ?? null
  }
  if (buf.length >= 8 && buf.subarray(0, 8).equals(OLE)) {
    const ext = /\.([a-z]+)$/i.exec(name.trim())?.[1]?.toLowerCase() ?? ''
    return LEGACY[ext] ?? null
  }
  return null
}

/** Base64 auspacken und prüfen: nicht leer, höchstens 3 MB, echter Bildkopf */
export function checkImage(base64: string) {
  const buf = Buffer.from(base64, 'base64')
  if (!buf.length) throw new ServiceError('Bitte ein Bild wählen.', 400)
  if (buf.length > ATTACHMENT_MAX_BYTES) throw new ServiceError('Das Bild ist größer als 3 MB.', 400)
  const mime = sniffImage(buf)
  if (!mime) throw new ServiceError('Bitte ein Bild wählen (PNG, JPG oder WebP).', 400)
  return { buf, mime }
}

/**
 * Briefing-Anlage prüfen: ohne `docs` (Schalter briefing.reading aus) nur Bilder wie bisher, sonst auch Dokumente.
 * Bilder höchstens 3 MB, Dokumente höchstens 10 MB.
 */
export function checkBriefingFile(base64: string, name: string, docs: boolean) {
  if (!docs) return checkImage(base64)
  const buf = Buffer.from(base64, 'base64')
  if (!buf.length) throw new ServiceError('Bitte eine Datei wählen.', 400)
  const mime = sniffBriefingFile(buf, name)
  if (!mime) throw new ServiceError('Erlaubt sind Bilder (PNG, JPG, WebP, GIF), PDF, Word, Excel, PowerPoint und OpenDocument (ODT, ODS, ODP).', 400)
  const image = briefingFileType(mime)?.image ?? false
  if (image && buf.length > BRIEFING_IMAGE_MAX_BYTES) throw new ServiceError('Das Bild ist größer als 3 MB.', 400)
  if (!image && buf.length > BRIEFING_DOC_MAX_BYTES) throw new ServiceError('Die Datei ist größer als 10 MB.', 400)
  return { buf, mime }
}

/** Titel ohne Eingabe: Dateiname ohne Endung, sonst „Lagekarte“ bzw. „Dokument“ */
function attachmentTitle(title: string, name: string, mime: string) {
  const t = title.trim() || name.trim().replace(/\.[^.]+$/, '')
  return t.slice(0, 128) || (mime.startsWith('image/') ? 'Lagekarte' : 'Dokument')
}

/**
 * Antwort-Kopf beim Ausliefern: Bilder und PDF im Browser öffnen, Office-Dateien herunterladen, beides mit Dateinamen aus
 * dem Titel. Nie als Seite ausführen (sandbox, nosniff).
 */
export function attachmentHeaders(row: { mime: string, title: string }) {
  const inline = row.mime.startsWith('image/') || row.mime === 'application/pdf'
  return {
    'Content-Type': row.mime,
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(briefingFileName(row.title, row.mime))}`,
    'Cache-Control': 'private, max-age=86400',
    'Content-Security-Policy': 'default-src \'none\'; img-src \'self\'; style-src \'unsafe-inline\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  }
}

export interface AttachmentInput { title: string, base64: string, name?: string, docs?: boolean }

export async function requireBriefingEdit(db: Db, v: Viewer, missionId: number) {
  const [m] = await db.select({ id: s.mission.id, status: s.mission.status, builderId: s.mission.builderId }).from(s.mission).where(eq(s.mission.id, missionId))
  if (!m) throw new ServiceError('Mission nicht gefunden.', 404)
  const zeusIds = (await db.select({ id: s.missionZeus.memberId }).from(s.missionZeus).where(eq(s.missionZeus.missionId, missionId))).map(z => z.id)
  const may = canManageMission({ m: m as never, zeusIds }, { memberId: v.id, permissions: v.permissions })
    || (m.status === 'ended' && v.permissions.includes('event.edit'))
  if (!may) throw new ServiceError('Anlagen bearbeiten dürfen Zeus, Missionsbauer und „Alle Missionen verwalten“.', 403)
}

/** Anlagen einer Mission ohne Bilddaten, mit Adresse zum Laden */
export async function listAttachments(db: Db, missionId: number) {
  // ref = Upload-ID: bleibt bei der Übernahme aus dem Entwurf gleich, darauf verweisen Bild-Bausteine (WUN-62)
  const rows = await db.select({ id: s.briefingAttachment.id, ref: s.briefingAttachment.uploadId, title: s.briefingAttachment.title, mime: s.upload.mime, bytes: s.upload.bytes, createdAt: s.briefingAttachment.createdAt })
    .from(s.briefingAttachment).innerJoin(s.upload, eq(s.upload.id, s.briefingAttachment.uploadId)).where(eq(s.briefingAttachment.missionId, missionId)).orderBy(asc(s.briefingAttachment.sort), asc(s.briefingAttachment.id))
  return rows.map(r => ({ ...r, url: `/api/missions/${missionId}/attachments/${r.id}` }))
}

export async function addAttachment(db: Database, v: Viewer, missionId: number, input: AttachmentInput) {
  await requireBriefingEdit(db, v, missionId)
  const { buf, mime } = checkBriefingFile(input.base64, input.name ?? '', input.docs ?? false)
  const [n] = await db.select({ n: count() }).from(s.briefingAttachment).where(eq(s.briefingAttachment.missionId, missionId))
  if ((n?.n ?? 0) >= ATTACHMENT_MAX_COUNT) throw new ServiceError(`Höchstens ${ATTACHMENT_MAX_COUNT} Anlagen je Mission.`, 409)
  const title = attachmentTitle(input.title, input.name ?? '', mime)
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
  return r && file ? { ...file, title: r.title, ref: r.uploadId } : null
}

/*
 * Anlagen im Erstell-Assistenten (WUN-45): Die Mission gibt es noch nicht, also hängen die Bilder am eigenen Entwurf.
 * Nur die Person, der der Entwurf gehört, sieht und ändert sie (fremde Entwürfe → 404 wie bei den Entwürfen selbst).
 * Beim Veröffentlichen übernimmt adoptDraftAttachments sie als Briefing-Anlagen der neuen Mission.
 */
async function requireOwnDraft(db: Db, memberId: number, draftId: number) {
  const [d] = await db.select({ id: s.missionDraft.id }).from(s.missionDraft).where(and(eq(s.missionDraft.id, draftId), eq(s.missionDraft.memberId, memberId)))
  if (!d) throw new ServiceError('Entwurf nicht gefunden.', 404)
}

export async function listDraftAttachments(db: Db, memberId: number, draftId: number) {
  await requireOwnDraft(db, memberId, draftId)
  const rows = await db.select({ id: s.missionDraftAttachment.id, ref: s.missionDraftAttachment.uploadId, title: s.missionDraftAttachment.title, mime: s.upload.mime, bytes: s.upload.bytes, createdAt: s.missionDraftAttachment.createdAt })
    .from(s.missionDraftAttachment).innerJoin(s.upload, eq(s.upload.id, s.missionDraftAttachment.uploadId))
    .where(eq(s.missionDraftAttachment.draftId, draftId)).orderBy(asc(s.missionDraftAttachment.sort), asc(s.missionDraftAttachment.id))
  return rows.map(r => ({ ...r, url: `/api/mission-drafts/${draftId}/attachments/${r.id}` }))
}

export async function addDraftAttachment(db: Database, memberId: number, draftId: number, input: AttachmentInput) {
  await requireOwnDraft(db, memberId, draftId)
  const { buf, mime } = checkBriefingFile(input.base64, input.name ?? '', input.docs ?? false)
  const [n] = await db.select({ n: count() }).from(s.missionDraftAttachment).where(eq(s.missionDraftAttachment.draftId, draftId))
  if ((n?.n ?? 0) >= ATTACHMENT_MAX_COUNT) throw new ServiceError(`Höchstens ${ATTACHMENT_MAX_COUNT} Anlagen je Mission.`, 409)
  const title = attachmentTitle(input.title, input.name ?? '', mime)
  return db.transaction(async (tx) => {
    const uploadId = await storeUpload(tx, { kind: 'briefing', mime, data: buf, uploadedById: memberId })
    const [r] = await tx.insert(s.missionDraftAttachment).values({ draftId, title, uploadId, sort: n?.n ?? 0 })
    return { id: r.insertId }
  })
}

export async function removeDraftAttachment(db: Database, memberId: number, draftId: number, attachmentId: number) {
  await requireOwnDraft(db, memberId, draftId)
  const where = and(eq(s.missionDraftAttachment.id, attachmentId), eq(s.missionDraftAttachment.draftId, draftId))
  const [cur] = await db.select({ uploadId: s.missionDraftAttachment.uploadId }).from(s.missionDraftAttachment).where(where)
  if (!cur) throw new ServiceError('Anlage nicht gefunden.', 404)
  await db.delete(s.missionDraftAttachment).where(where)
  await deleteUploads(db, [cur.uploadId])
}

export async function loadDraftAttachment(db: Db, memberId: number, draftId: number, attachmentId: number) {
  const [r] = await db.select({ uploadId: s.missionDraftAttachment.uploadId, title: s.missionDraftAttachment.title })
    .from(s.missionDraftAttachment).innerJoin(s.missionDraft, eq(s.missionDraft.id, s.missionDraftAttachment.draftId))
    .where(and(eq(s.missionDraftAttachment.id, attachmentId), eq(s.missionDraftAttachment.draftId, draftId), eq(s.missionDraft.memberId, memberId)))
  const file = r ? await loadUpload(db, r.uploadId) : null
  return r && file ? { ...file, title: r.title } : null
}

/**
 * Nach dem Veröffentlichen: Anlagen des eigenen Entwurfs an die Mission hängen (hinter vorhandene, bis zur Obergrenze).
 * Die Dateien bleiben dieselben, nur der Verweis wechselt die Tabelle. Danach darf der Entwurf gelöscht werden.
 */
export async function adoptDraftAttachments(db: Database, memberId: number, draftId: number, missionId: number) {
  const [d] = await db.select({ id: s.missionDraft.id }).from(s.missionDraft).where(and(eq(s.missionDraft.id, draftId), eq(s.missionDraft.memberId, memberId)))
  if (!d) return 0
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(s.missionDraftAttachment).where(eq(s.missionDraftAttachment.draftId, draftId))
      .orderBy(asc(s.missionDraftAttachment.sort), asc(s.missionDraftAttachment.id))
    if (!rows.length) return 0
    const [n] = await tx.select({ n: count() }).from(s.briefingAttachment).where(eq(s.briefingAttachment.missionId, missionId))
    const start = n?.n ?? 0
    const take = rows.slice(0, Math.max(0, ATTACHMENT_MAX_COUNT - start))
    if (take.length) {
      await tx.insert(s.briefingAttachment).values(take.map((r, i) => ({ missionId, title: r.title, uploadId: r.uploadId, sort: start + i, uploadedById: memberId, createdAt: r.createdAt })))
    }
    await tx.delete(s.missionDraftAttachment).where(eq(s.missionDraftAttachment.draftId, draftId))
    await deleteUploads(tx, rows.slice(take.length).map(r => r.uploadId))
    return take.length
  })
}
