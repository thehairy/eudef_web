/**
 * Einsatz-Galerie (Reiter „04 Bilder“, Regeln in @eudef/domain gallery.ts): Hochladen, Markieren, Stimme „Bild der
 * Woche“, Melden, Moderation mit Papierkorb und Protokoll. Bilddaten liegen in `upload` (MEDIUMBLOB, Art gallery) und werden
 * nur über das Portal mit Anmeldung ausgeliefert.
 *
 * Teilnehmer eines Einsatzes: nach dem AAR die Teilnahmen des Einsatzes, vorher die Slotbelegung; dazu immer die
 * Zeus der Mission. Moderatoren haben die Funktion „Galerie moderieren“ (Superuser immer).
 */
import { and, asc, count, desc, eq, gte, inArray, isNotNull, lt, ne, schema as s, type SQL, sql } from '@eudef/db'
import {
  GALLERY_DELETE_REASONS, GALLERY_IMAGE, GALLERY_REPORT_REASONS, GALLERY_SETTING, type GalleryDeleteReason, type GalleryReportReason,
  type GallerySettings, galleryVisibleTo, galleryWeek, isoWeekNo, normalizeGallerySettings, statusAfterReport, uploadWindow,
  voteEligible, weekWinner,
} from '@eudef/domain'
import { sniffImage } from './briefing-attachments.ts'
import { deleteUploads, loadUpload, storeUpload } from './uploads.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import type { Db } from './people.ts'

export interface GalleryViewer { id: number, callsign: string, permissions: readonly string[], isSuperuser: boolean }

type Status = (typeof s.GALLERY_STATUS)[number]
const DAY = 864e5

export const isModerator = (v: { permissions: readonly string[] }) => v.permissions.includes('gallery.moderate')

const fileUrl = (id: number, variant: 'thumb' | 'large') => `/api/gallery/${id}/${variant}`

async function audit(db: Db, actorId: number | null, action: string, imageId: number, data: Record<string, unknown>) {
  await db.insert(s.auditLog).values({ actorId, action, entity: 'gallery_image', entityId: String(imageId), data })
}

/* ── Einstellungen ─────────────────────────────────────────────────────────── */

export async function loadGallerySettings(db: Db): Promise<GallerySettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, GALLERY_SETTING)).limit(1)
  return normalizeGallerySettings(row?.value)
}

export async function saveGallerySettings(db: Db, actor: Actor, input: unknown) {
  const value = normalizeGallerySettings(input)
  await db.insert(s.setting).values({ key: GALLERY_SETTING, value, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'gallery.settings', entity: 'setting', entityId: GALLERY_SETTING, data: { ...value } })
  return value
}

/* ── Einsatz ───────────────────────────────────────────────────────────────── */

interface MissionCtx {
  id: number
  title: string
  status: string
  startsAt: Date
  endsAt: Date
  aarAt: Date | null
  zeusIds: number[]
  /** Teilnehmer inkl. Zeus */
  participantIds: number[]
}

async function missionCtx(db: Db, missionId: number): Promise<MissionCtx> {
  const [m] = await db.select({ id: s.mission.id, title: s.mission.title, status: s.mission.status, startsAt: s.mission.startsAt, endsAt: s.mission.endsAt })
    .from(s.mission).where(eq(s.mission.id, missionId))
  if (!m) throw new ServiceError('Mission nicht gefunden.', 404)
  const [op] = await db.select({ id: s.operation.id, aarAt: s.aar.finalizedAt, aarStatus: s.aar.status })
    .from(s.operation).leftJoin(s.aar, eq(s.aar.operationId, s.operation.id)).where(eq(s.operation.missionId, missionId))
  const zeusIds = (await db.select({ id: s.missionZeus.memberId }).from(s.missionZeus).where(eq(s.missionZeus.missionId, missionId))).map(r => r.id)
  let people: number[] = []
  if (op) {
    people = (await db.select({ id: s.participation.memberId }).from(s.participation).where(and(eq(s.participation.operationId, op.id), isNotNull(s.participation.memberId))))
      .map(r => r.id!)
  }
  if (!people.length) {
    people = (await db.select({ id: s.slotAssignment.memberId }).from(s.slotAssignment).where(eq(s.slotAssignment.missionId, missionId))).map(r => r.id)
  }
  return {
    ...m,
    aarAt: op?.aarStatus === 'final' ? op.aarAt ?? null : null,
    zeusIds,
    participantIds: [...new Set([...zeusIds, ...people])],
  }
}

async function namesOf(db: Db, ids: readonly (number | null)[]): Promise<Map<number, string>> {
  const u = [...new Set(ids.filter((x): x is number => x != null))]
  if (!u.length) return new Map()
  return new Map((await db.select({ id: s.member.id, c: s.member.callsign }).from(s.member).where(inArray(s.member.id, u))).map(r => [r.id, r.c]))
}

/** Phasen aus Punkt 3b des Briefings (Namen) */
async function phasesOf(db: Db, missionId: number): Promise<string[]> {
  const [b] = await db.select({ data: s.briefing.data }).from(s.briefing).where(eq(s.briefing.missionId, missionId))
  const ph = (b?.data as { phasen?: { name?: unknown }[] } | undefined)?.phasen
  return Array.isArray(ph) ? ph.map(p => typeof p?.name === 'string' ? p.name.trim() : '').filter(Boolean).slice(0, 20) : []
}

/** Gewinner je Woche für die Wochen, in denen die Bilder Stimmen bekamen */
async function winnersFor(db: Db, imageIds: readonly number[]): Promise<Map<number, string[]>> {
  const out = new Map<number, string[]>()
  if (!imageIds.length) return out
  const weeks = [...new Set((await db.selectDistinct({ week: s.galleryVote.week }).from(s.galleryVote).where(inArray(s.galleryVote.imageId, [...imageIds]))).map(r => r.week))]
  for (const week of weeks) {
    const w = await weekPick(db, week)
    if (w && imageIds.includes(w.imageId)) out.set(w.imageId, [...(out.get(w.imageId) ?? []), week])
  }
  return out
}

/** Bild der Woche einer Woche (Montag): nur sichtbare Bilder zählen */
export async function weekPick(db: Db, week: string) {
  const rows = await db.select({ imageId: s.galleryVote.imageId, votes: count(), createdAt: s.galleryImage.createdAt })
    .from(s.galleryVote).innerJoin(s.galleryImage, eq(s.galleryImage.id, s.galleryVote.imageId))
    .where(and(eq(s.galleryVote.week, week), eq(s.galleryImage.status, 'visible')))
    .groupBy(s.galleryVote.imageId, s.galleryImage.createdAt)
  return weekWinner(rows)
}

/* ── Reiter „04 Bilder“ ────────────────────────────────────────────────────── */

export async function missionGallery(db: Db, v: GalleryViewer, missionId: number, now = new Date()) {
  const ctx = await missionCtx(db, missionId)
  const settings = await loadGallerySettings(db)
  const win = uploadWindow(ctx, settings, now)
  const mod = isModerator(v)
  const participant = ctx.participantIds.includes(v.id)

  const rows = await db.select({
    id: s.galleryImage.id, title: s.galleryImage.title, phase: s.galleryImage.phase, width: s.galleryImage.width, height: s.galleryImage.height,
    status: s.galleryImage.status, createdAt: s.galleryImage.createdAt, uploaderId: s.galleryImage.uploaderId,
  }).from(s.galleryImage).where(and(eq(s.galleryImage.missionId, missionId), ne(s.galleryImage.status, 'deleted')))
    .orderBy(asc(s.galleryImage.createdAt), asc(s.galleryImage.id))
  const images = rows.filter(r => galleryVisibleTo(r.status, { isModerator: mod, isUploader: r.uploaderId === v.id }))
  const ids = images.map(r => r.id)

  const [tags, votes, reports, mine, winners, likes] = await Promise.all([
    ids.length ? db.select({ imageId: s.galleryTag.imageId, memberId: s.galleryTag.memberId }).from(s.galleryTag).where(inArray(s.galleryTag.imageId, ids)) : [],
    ids.length ? db.select({ imageId: s.galleryVote.imageId, n: count() }).from(s.galleryVote).where(inArray(s.galleryVote.imageId, ids)).groupBy(s.galleryVote.imageId) : [],
    ids.length ? db.select({ imageId: s.galleryReport.imageId, memberId: s.galleryReport.memberId, resolvedAt: s.galleryReport.resolvedAt }).from(s.galleryReport).where(inArray(s.galleryReport.imageId, ids)) : [],
    db.select({ n: count() }).from(s.galleryImage).where(and(eq(s.galleryImage.missionId, missionId), eq(s.galleryImage.uploaderId, v.id))),
    winnersFor(db, ids),
    ids.length ? db.select({ imageId: s.galleryLike.imageId, memberId: s.galleryLike.memberId }).from(s.galleryLike).where(inArray(s.galleryLike.imageId, ids)) : [],
  ])
  const week = galleryWeek(now)
  const [myVote] = await db.select({ imageId: s.galleryVote.imageId }).from(s.galleryVote).where(and(eq(s.galleryVote.week, week), eq(s.galleryVote.memberId, v.id)))
  const names = await namesOf(db, [...ctx.participantIds, ...images.map(i => i.uploaderId), ...tags.map(t => t.memberId)])
  const voteOf = new Map(votes.map(r => [r.imageId, r.n]))

  return {
    missionId,
    viewerId: v.id,
    visible: win.visible || images.length > 0,
    window: { open: win.open, until: win.until, reason: win.reason },
    canUpload: win.open && participant,
    participant,
    quota: { used: mine[0]?.n ?? 0, max: settings.maxPerMission },
    maxInputMb: settings.maxInputMb,
    image: GALLERY_IMAGE,
    isModerator: mod,
    voting: settings.voting,
    week: { monday: week, no: isoWeekNo(week) },
    myVote: myVote?.imageId ?? null,
    participants: ctx.participantIds.map(id => ({ id, name: names.get(id) ?? '?' })).sort((a, b) => a.name.localeCompare(b.name, 'de')),
    phases: await phasesOf(db, missionId),
    reportReasons: Object.entries(GALLERY_REPORT_REASONS).map(([key, label]) => ({ key, label })),
    deleteReasons: Object.entries(GALLERY_DELETE_REASONS).map(([key, label]) => ({ key, label })),
    hideAt: settings.hideAt,
    images: images.map((r) => {
      const own = r.uploaderId === v.id
      const open = reports.filter(x => x.imageId === r.id && !x.resolvedAt)
      return {
        id: r.id,
        title: r.title,
        phase: r.phase,
        width: r.width,
        height: r.height,
        status: r.status as Exclude<Status, 'deleted'>,
        createdAt: r.createdAt,
        uploader: r.uploaderId ? { id: r.uploaderId, name: names.get(r.uploaderId) ?? '?' } : null,
        own,
        tags: tags.filter(t => t.imageId === r.id).map(t => ({ id: t.memberId, name: names.get(t.memberId) ?? '?' })).sort((a, b) => a.name.localeCompare(b.name, 'de')),
        votes: voteOf.get(r.id) ?? 0,
        votable: settings.voting && !own && r.status === 'visible' && voteEligible(r.createdAt, week),
        likes: likes.filter(l => l.imageId === r.id).length,
        liked: likes.some(l => l.imageId === r.id && l.memberId === v.id),
        likable: !own && r.status === 'visible',
        weeksWon: (winners.get(r.id) ?? []).filter(w => w < week).map(w => isoWeekNo(w)),
        reports: mod ? open.length : null,
        reported: reports.some(x => x.imageId === r.id && x.memberId === v.id),
        thumb: fileUrl(r.id, 'thumb'),
        large: fileUrl(r.id, 'large'),
      }
    }),
  }
}

export type MissionGallery = Awaited<ReturnType<typeof missionGallery>>

/* ── Hochladen ─────────────────────────────────────────────────────────────── */

export interface UploadInput {
  title: string
  phase: string
  tags: number[]
  width: number
  height: number
  /** Base64 der großen Fassung und der Vorschau (im Browser erzeugt) */
  large: string
  thumb: string
}

function imageBuffer(b64: string, max: number, what: string): { buf: Buffer, mime: string } {
  const buf = Buffer.from(b64, 'base64')
  if (!buf.length) throw new ServiceError('Bitte ein Bild wählen.', 400)
  if (buf.length > max) throw new ServiceError(`${what} ist zu groß (höchstens ${Math.round(max / 1024)} KB nach dem Verkleinern).`, 400)
  const mime = sniffImage(buf)
  if (!mime) throw new ServiceError('Nur Bilder (WebP, JPG oder PNG).', 400)
  return { buf, mime }
}

export async function uploadImage(db: Db, v: GalleryViewer, missionId: number, input: UploadInput, now = new Date()) {
  const ctx = await missionCtx(db, missionId)
  const settings = await loadGallerySettings(db)
  const win = uploadWindow(ctx, settings, now)
  if (!win.open) throw new ServiceError(win.reason || 'Hochladen ist geschlossen.', 409)
  if (!ctx.participantIds.includes(v.id)) throw new ServiceError('Bilder laden Teilnehmer und Zeus dieses Einsatzes hoch.', 403)
  const [mine] = await db.select({ n: count() }).from(s.galleryImage).where(and(eq(s.galleryImage.missionId, missionId), eq(s.galleryImage.uploaderId, v.id)))
  if ((mine?.n ?? 0) >= settings.maxPerMission) throw new ServiceError(`Höchstens ${settings.maxPerMission} Bilder je Person und Einsatz.`, 409)
  const w = Math.round(input.width)
  const h = Math.round(input.height)
  if (!(w >= 1 && h >= 1 && w <= GALLERY_IMAGE.maxPixels && h <= GALLERY_IMAGE.maxPixels)) throw new ServiceError('Ungültige Bildgröße.', 400)
  const large = imageBuffer(input.large, GALLERY_IMAGE.maxLargeBytes, 'Das Bild')
  const thumb = imageBuffer(input.thumb, GALLERY_IMAGE.maxThumbBytes, 'Die Vorschau')
  const phases = await phasesOf(db, missionId)
  const phase = phases.includes(input.phase.trim()) ? input.phase.trim() : ''
  const tags = [...new Set(input.tags)].filter(id => ctx.participantIds.includes(id)).slice(0, 40)
  const title = input.title.trim().slice(0, GALLERY_IMAGE.titleMax)

  const largeUploadId = await storeUpload(db, { kind: 'gallery', mime: large.mime, data: large.buf, uploadedById: v.id, createdAt: now })
  const thumbUploadId = await storeUpload(db, { kind: 'gallery', mime: thumb.mime, data: thumb.buf, uploadedById: v.id, createdAt: now })
  const [r] = await db.insert(s.galleryImage).values({ missionId, uploaderId: v.id, title, phase, width: w, height: h, bytes: large.buf.length, largeUploadId, thumbUploadId, createdAt: now })
  const id = r.insertId
  if (tags.length) await db.insert(s.galleryTag).values(tags.map(memberId => ({ imageId: id, memberId, byId: v.id })))
  await audit(db, v.id, 'gallery.upload', id, { title, missionId, mission: ctx.title })
  return { id }
}

/* ── Aktionen am Bild ──────────────────────────────────────────────────────── */

export type GalleryAction
  = | { action: 'vote', on: boolean }
    | { action: 'like', on: boolean }
    | { action: 'report', reason: GalleryReportReason, note?: string }
    | { action: 'untagSelf' }
    | { action: 'tags', memberIds: number[] }
    | { action: 'edit', title: string, phase: string }
    | { action: 'deleteOwn' }
    | { action: 'delete', reason: GalleryDeleteReason, note?: string }
    | { action: 'release' }
    | { action: 'restore' }
    | { action: 'purge' }
    | { action: 'untag', memberId: number }

async function loadImage(db: Db, id: number) {
  const [img] = await db.select({
    id: s.galleryImage.id, missionId: s.galleryImage.missionId, uploaderId: s.galleryImage.uploaderId, title: s.galleryImage.title,
    status: s.galleryImage.status, createdAt: s.galleryImage.createdAt, missionTitle: s.mission.title,
  }).from(s.galleryImage).innerJoin(s.mission, eq(s.mission.id, s.galleryImage.missionId)).where(eq(s.galleryImage.id, id))
  if (!img) throw new ServiceError('Bild nicht gefunden.', 404)
  return img
}

const label = (img: { title: string }) => img.title ? `„${img.title}“` : 'Bild ohne Titel'

export async function galleryAction(db: Db, v: GalleryViewer, imageId: number, a: GalleryAction, now = new Date()) {
  const img = await loadImage(db, imageId)
  const mod = isModerator(v)
  const own = img.uploaderId === v.id
  const needMod = () => {
    if (!mod) throw new ServiceError('Das dürfen nur Moderatoren der Galerie.', 403)
  }
  const visibleToMe = galleryVisibleTo(img.status, { isModerator: mod, isUploader: own })
  if (!visibleToMe && !(mod && ['restore', 'purge'].includes(a.action))) throw new ServiceError('Bild nicht gefunden.', 404)
  const snap = { title: img.title, missionId: img.missionId, mission: img.missionTitle }

  switch (a.action) {
    case 'vote': {
      const settings = await loadGallerySettings(db)
      if (!settings.voting) throw new ServiceError('Die Abstimmung ist ausgeschaltet.', 409)
      const week = galleryWeek(now)
      if (!a.on) {
        await db.delete(s.galleryVote).where(and(eq(s.galleryVote.week, week), eq(s.galleryVote.memberId, v.id), eq(s.galleryVote.imageId, imageId)))
        return { ok: true }
      }
      if (own) throw new ServiceError('Eigene Bilder kannst du nicht wählen.', 409)
      if (img.status !== 'visible') throw new ServiceError('Dieses Bild ist ausgeblendet.', 409)
      if (!voteEligible(img.createdAt, week)) throw new ServiceError('Wählbar sind Bilder aus dieser und der letzten Woche.', 409)
      await db.insert(s.galleryVote).values({ week, memberId: v.id, imageId, at: now }).onDuplicateKeyUpdate({ set: { imageId, at: now } })
      return { ok: true }
    }
    case 'like': {
      // „Gefällt mir“ geht immer, auch ohne Abstimmung und für alte Bilder
      if (!a.on) {
        await db.delete(s.galleryLike).where(and(eq(s.galleryLike.imageId, imageId), eq(s.galleryLike.memberId, v.id)))
        return { ok: true }
      }
      if (own) throw new ServiceError('Eigene Bilder kannst du nicht mögen.', 409)
      if (img.status !== 'visible') throw new ServiceError('Dieses Bild ist ausgeblendet.', 409)
      await db.insert(s.galleryLike).values({ imageId, memberId: v.id, at: now }).onDuplicateKeyUpdate({ set: { at: now } })
      return { ok: true }
    }
    case 'report': {
      if (own) throw new ServiceError('Eigene Bilder kannst du löschen statt melden.', 409)
      const note = (a.note ?? '').trim().slice(0, GALLERY_IMAGE.noteMax)
      const [dup] = await db.select({ id: s.galleryReport.id }).from(s.galleryReport).where(and(eq(s.galleryReport.imageId, imageId), eq(s.galleryReport.memberId, v.id)))
      if (dup) throw new ServiceError('Du hast dieses Bild schon gemeldet.', 409)
      await db.insert(s.galleryReport).values({ imageId, memberId: v.id, reason: a.reason, note, createdAt: now })
      const settings = await loadGallerySettings(db)
      const [open] = await db.select({ n: count() }).from(s.galleryReport).where(and(eq(s.galleryReport.imageId, imageId), sql`${s.galleryReport.resolvedAt} IS NULL`))
      const next = statusAfterReport(img.status, open?.n ?? 0, settings.hideAt)
      if (next !== img.status) {
        await db.update(s.galleryImage).set({ status: next }).where(eq(s.galleryImage.id, imageId))
        await audit(db, null, 'gallery.hide', imageId, { ...snap, reports: open?.n ?? 0 })
      }
      await audit(db, v.id, 'gallery.report', imageId, { ...snap, reason: a.reason })
      return { ok: true, hidden: next === 'hidden' }
    }
    case 'untagSelf': {
      await db.delete(s.galleryTag).where(and(eq(s.galleryTag.imageId, imageId), eq(s.galleryTag.memberId, v.id)))
      return { ok: true }
    }
    case 'tags': {
      if (!own && !mod) throw new ServiceError('Markieren darf, wer das Bild hochgeladen hat.', 403)
      const ctx = await missionCtx(db, img.missionId)
      const want = [...new Set(a.memberIds)].filter(id => ctx.participantIds.includes(id)).slice(0, 40)
      const have = (await db.select({ id: s.galleryTag.memberId }).from(s.galleryTag).where(eq(s.galleryTag.imageId, imageId))).map(r => r.id)
      const drop = have.filter(id => !want.includes(id))
      const add = want.filter(id => !have.includes(id))
      if (drop.length) await db.delete(s.galleryTag).where(and(eq(s.galleryTag.imageId, imageId), inArray(s.galleryTag.memberId, drop)))
      if (add.length) await db.insert(s.galleryTag).values(add.map(memberId => ({ imageId, memberId, byId: v.id })))
      if (!own && drop.length) await audit(db, v.id, 'gallery.untag', imageId, { ...snap, removed: drop.length })
      return { ok: true }
    }
    case 'untag': {
      needMod()
      const [r] = await db.delete(s.galleryTag).where(and(eq(s.galleryTag.imageId, imageId), eq(s.galleryTag.memberId, a.memberId)))
      if (r.affectedRows) await audit(db, v.id, 'gallery.untag', imageId, { ...snap, removed: 1 })
      return { ok: true }
    }
    case 'edit': {
      const title = a.title.trim().slice(0, GALLERY_IMAGE.titleMax)
      if (own) {
        const phases = await phasesOf(db, img.missionId)
        const phase = phases.includes(a.phase.trim()) ? a.phase.trim() : ''
        await db.update(s.galleryImage).set({ title, phase }).where(eq(s.galleryImage.id, imageId))
        return { ok: true }
      }
      // Moderatoren dürfen den Titel nur entfernen, nicht umschreiben
      needMod()
      if (title) throw new ServiceError('Moderatoren können den Titel nur entfernen.', 400)
      await db.update(s.galleryImage).set({ title: '' }).where(eq(s.galleryImage.id, imageId))
      await audit(db, v.id, 'gallery.clearTitle', imageId, snap)
      return { ok: true }
    }
    case 'deleteOwn': {
      if (!own) throw new ServiceError('Nur eigene Bilder.', 403)
      await removeGalleryImages(db, eq(s.galleryImage.id, imageId))
      await audit(db, v.id, 'gallery.deleteOwn', imageId, snap)
      return { ok: true }
    }
    case 'delete': {
      needMod()
      if (img.status === 'deleted') throw new ServiceError('Das Bild liegt schon im Papierkorb.', 409)
      const note = (a.note ?? '').trim().slice(0, GALLERY_IMAGE.noteMax)
      await db.update(s.galleryImage).set({ status: 'deleted', deletedAt: now, deletedById: v.id, deleteReason: a.reason, deleteNote: note }).where(eq(s.galleryImage.id, imageId))
      await db.update(s.galleryReport).set({ resolvedAt: now, resolvedById: v.id, outcome: 'deleted' })
        .where(and(eq(s.galleryReport.imageId, imageId), sql`${s.galleryReport.resolvedAt} IS NULL`))
      await audit(db, v.id, 'gallery.delete', imageId, { ...snap, reason: a.reason, note })
      if (img.uploaderId && img.uploaderId !== v.id) {
        const why = GALLERY_DELETE_REASONS[a.reason] + (note ? `: ${note}` : '')
        // Ohne Namen des Moderators (Plan 07.12.2026)
        await notifyMembers(db, [img.uploaderId], {
          title: 'Dein Bild wurde gelöscht',
          body: `${label(img)} aus ${img.missionTitle} wurde von der Moderation gelöscht. Grund: ${why}.`,
          link: `/portal/missionen/${img.missionId}?tab=bilder`,
        }, now)
      }
      return { ok: true }
    }
    case 'release': {
      needMod()
      if (img.status === 'deleted') throw new ServiceError('Gelöschte Bilder stellst du im Papierkorb wieder her.', 409)
      const [n] = await db.select({ n: count() }).from(s.galleryReport).where(and(eq(s.galleryReport.imageId, imageId), sql`${s.galleryReport.resolvedAt} IS NULL`))
      await db.update(s.galleryImage).set({ status: 'visible' }).where(eq(s.galleryImage.id, imageId))
      await db.update(s.galleryReport).set({ resolvedAt: now, resolvedById: v.id, outcome: 'released' })
        .where(and(eq(s.galleryReport.imageId, imageId), sql`${s.galleryReport.resolvedAt} IS NULL`))
      await audit(db, v.id, 'gallery.release', imageId, { ...snap, reports: n?.n ?? 0 })
      return { ok: true }
    }
    case 'restore': {
      needMod()
      if (img.status !== 'deleted') throw new ServiceError('Das Bild liegt nicht im Papierkorb.', 409)
      await db.update(s.galleryImage).set({ status: 'visible', deletedAt: null, deletedById: null, deleteReason: '', deleteNote: '' }).where(eq(s.galleryImage.id, imageId))
      await audit(db, v.id, 'gallery.restore', imageId, snap)
      return { ok: true }
    }
    case 'purge': {
      needMod()
      if (img.status !== 'deleted') throw new ServiceError('Endgültig löschen geht nur im Papierkorb.', 409)
      await removeGalleryImages(db, eq(s.galleryImage.id, imageId))
      await audit(db, v.id, 'gallery.purge', imageId, snap)
      return { ok: true }
    }
  }
}

/* ── Auslieferung ──────────────────────────────────────────────────────────── */

export async function loadGalleryFile(db: Db, v: GalleryViewer, imageId: number, variant: 'large' | 'thumb') {
  const [img] = await db.select({ status: s.galleryImage.status, uploaderId: s.galleryImage.uploaderId, large: s.galleryImage.largeUploadId, thumb: s.galleryImage.thumbUploadId }).from(s.galleryImage).where(eq(s.galleryImage.id, imageId))
  if (!img) return null
  const mod = isModerator(v)
  if (!galleryVisibleTo(img.status, { isModerator: mod, isUploader: img.uploaderId === v.id }) && !(mod && img.status === 'deleted')) return null
  const f = await loadUpload(db, variant === 'large' ? img.large : img.thumb, 'gallery')
  return f ? { ...f, status: img.status } : null
}

/* ── AAR und Dashboard ─────────────────────────────────────────────────────── */

/** Streifen im Einsatzbericht: die n meistgewählten sichtbaren Bilder einer Mission */
export async function topImages(db: Db, missionId: number, n = 3) {
  const rows = await db.select({
    id: s.galleryImage.id, title: s.galleryImage.title, uploaderId: s.galleryImage.uploaderId, createdAt: s.galleryImage.createdAt,
    votes: sql<number>`(SELECT COUNT(*) FROM ${s.galleryVote} WHERE ${s.galleryVote.imageId} = ${s.galleryImage.id})`.mapWith(Number),
  }).from(s.galleryImage).where(and(eq(s.galleryImage.missionId, missionId), eq(s.galleryImage.status, 'visible')))
  const [total] = await db.select({ n: count() }).from(s.galleryImage).where(and(eq(s.galleryImage.missionId, missionId), eq(s.galleryImage.status, 'visible')))
  const top = rows.sort((a, b) => b.votes - a.votes || +a.createdAt - +b.createdAt || a.id - b.id).slice(0, n)
  const names = await namesOf(db, top.map(r => r.uploaderId))
  return {
    total: total?.n ?? 0,
    images: top.map(r => ({ id: r.id, title: r.title, votes: r.votes, by: r.uploaderId ? names.get(r.uploaderId) ?? '?' : null, thumb: fileUrl(r.id, 'thumb') })),
  }
}

/** Bild der letzten abgeschlossenen Woche für den Dashboard-Rückblick (und die Startseite) */
export async function lastWeekPick(db: Db, now = new Date()) {
  const week = galleryWeek(new Date(now.getTime() - 7 * DAY))
  const w = await weekPick(db, week)
  if (!w) return null
  const [img] = await db.select({ id: s.galleryImage.id, title: s.galleryImage.title, missionId: s.galleryImage.missionId, missionTitle: s.mission.title, uploaderId: s.galleryImage.uploaderId })
    .from(s.galleryImage).innerJoin(s.mission, eq(s.mission.id, s.galleryImage.missionId)).where(eq(s.galleryImage.id, w.imageId))
  if (!img) return null
  const names = await namesOf(db, [img.uploaderId])
  return {
    week, weekNo: isoWeekNo(week), votes: w.votes, id: img.id, title: img.title, missionId: img.missionId, missionTitle: img.missionTitle,
    by: img.uploaderId ? names.get(img.uploaderId) ?? null : null, large: fileUrl(img.id, 'large'), thumb: fileUrl(img.id, 'thumb'),
  }
}

/** Bild der Woche für Gäste (Startseite): nur mit Freigabe im Adminpanel, Name des Uploaders nur bei „mit Name“ */
export async function publicWeekly(db: Db, now = new Date()) {
  const settings = await loadGallerySettings(db)
  if (settings.publicWeekly === 'off') return null
  const p = await lastWeekPick(db, now)
  if (!p) return null
  return { id: p.id, weekNo: p.weekNo, title: p.title, mission: p.missionTitle, by: settings.publicWeekly === 'named' ? p.by : null, image: `/api/public/gallery-week/${p.id}` }
}

/* ── Adminpanel › Portal & Rechte › Galerie ───────────────────────────────── */

const LOG_LABEL: Record<string, string> = {
  'gallery.upload': 'Hochgeladen',
  'gallery.report': 'Gemeldet',
  'gallery.hide': 'Ausgeblendet',
  'gallery.release': 'Freigegeben',
  'gallery.delete': 'Gelöscht',
  'gallery.deleteOwn': 'Vom Uploader gelöscht',
  'gallery.restore': 'Wiederhergestellt',
  'gallery.purge': 'Endgültig gelöscht',
  'gallery.trashPurge': 'Papierkorb geleert',
  'gallery.untag': 'Markierung entfernt',
  'gallery.clearTitle': 'Titel entfernt',
}

export async function galleryAdmin(db: Db, v: GalleryViewer, now = new Date()) {
  const settings = await loadGallerySettings(db)
  const base = {
    id: s.galleryImage.id, title: s.galleryImage.title, missionId: s.galleryImage.missionId, missionTitle: s.mission.title, uploaderId: s.galleryImage.uploaderId,
    status: s.galleryImage.status, createdAt: s.galleryImage.createdAt, deletedAt: s.galleryImage.deletedAt, deletedById: s.galleryImage.deletedById,
    deleteReason: s.galleryImage.deleteReason, deleteNote: s.galleryImage.deleteNote,
  }
  const openReports = await db.select({ imageId: s.galleryReport.imageId, memberId: s.galleryReport.memberId, reason: s.galleryReport.reason, note: s.galleryReport.note, at: s.galleryReport.createdAt })
    .from(s.galleryReport).where(sql`${s.galleryReport.resolvedAt} IS NULL`).orderBy(asc(s.galleryReport.createdAt))
  const reportedIds = [...new Set(openReports.map(r => r.imageId))]
  const [reported, fresh, trash, log] = await Promise.all([
    reportedIds.length ? db.select(base).from(s.galleryImage).innerJoin(s.mission, eq(s.mission.id, s.galleryImage.missionId)).where(and(inArray(s.galleryImage.id, reportedIds), ne(s.galleryImage.status, 'deleted'))) : [],
    db.select(base).from(s.galleryImage).innerJoin(s.mission, eq(s.mission.id, s.galleryImage.missionId))
      .where(and(gte(s.galleryImage.createdAt, new Date(now.getTime() - 7 * DAY)), ne(s.galleryImage.status, 'deleted'))).orderBy(desc(s.galleryImage.createdAt)).limit(60),
    db.select(base).from(s.galleryImage).innerJoin(s.mission, eq(s.mission.id, s.galleryImage.missionId))
      .where(eq(s.galleryImage.status, 'deleted')).orderBy(desc(s.galleryImage.deletedAt)),
    db.select({ at: s.auditLog.at, action: s.auditLog.action, actorId: s.auditLog.actorId, entityId: s.auditLog.entityId, data: s.auditLog.data })
      .from(s.auditLog).where(and(eq(s.auditLog.entity, 'gallery_image'), gte(s.auditLog.at, new Date(now.getTime() - 365 * DAY)), ne(s.auditLog.action, 'gallery.upload')))
      .orderBy(desc(s.auditLog.at), desc(s.auditLog.id)).limit(200),
  ])
  const names = await namesOf(db, [
    ...openReports.map(r => r.memberId), ...[...reported, ...fresh, ...trash].flatMap(r => [r.uploaderId, r.deletedById]), ...log.map(l => l.actorId),
  ])
  const nm = (id: number | null) => id ? names.get(id) ?? '?' : null
  const card = (r: (typeof fresh)[number]) => ({
    id: r.id, title: r.title, missionId: r.missionId, missionTitle: r.missionTitle, by: nm(r.uploaderId), status: r.status, createdAt: r.createdAt, thumb: fileUrl(r.id, 'thumb'),
  })
  return {
    settings,
    canEditSettings: v.isSuperuser,
    reasons: Object.entries(GALLERY_DELETE_REASONS).map(([key, label]) => ({ key, label })),
    reported: reported.map(r => ({
      ...card(r),
      reports: openReports.filter(x => x.imageId === r.id).map(x => ({ reason: GALLERY_REPORT_REASONS[x.reason as GalleryReportReason] ?? x.reason, note: x.note, by: nm(x.memberId), at: x.at })),
    })).sort((a, b) => Number(b.status === 'hidden') - Number(a.status === 'hidden') || b.reports.length - a.reports.length),
    fresh: fresh.map(card),
    trash: trash.map(r => ({
      ...card(r), deletedAt: r.deletedAt, deletedBy: nm(r.deletedById), reason: GALLERY_DELETE_REASONS[r.deleteReason as GalleryDeleteReason] ?? r.deleteReason, note: r.deleteNote,
      purgeAt: r.deletedAt ? new Date(r.deletedAt.getTime() + settings.trashDays * DAY) : null,
    })),
    log: log.map((l) => {
      const d = (l.data ?? {}) as { title?: string, mission?: string, reason?: string, note?: string, reports?: number, removed?: number, count?: number }
      const parts = [
        l.action === 'gallery.trashPurge' ? `${d.count ?? 0} Bilder nach ${settings.trashDays} Tagen` : (d.title ? `„${d.title}“` : 'Bild ohne Titel'),
        d.mission,
        d.reason ? `Grund: ${GALLERY_DELETE_REASONS[d.reason as GalleryDeleteReason] ?? GALLERY_REPORT_REASONS[d.reason as GalleryReportReason] ?? d.reason}` : null,
        d.reports ? `${d.reports} ${d.reports === 1 ? 'Meldung' : 'Meldungen'}` : null,
      ].filter(Boolean)
      return { at: l.at, action: LOG_LABEL[l.action] ?? l.action, by: l.actorId ? nm(l.actorId) : 'automatisch', text: parts.join(' · '), imageId: Number(l.entityId) || null }
    }),
  }
}

/** Nächtlicher Job: Papierkorb nach n Tagen endgültig leeren */
export async function purgeGalleryTrash(db: Db, now = new Date()) {
  const settings = await loadGallerySettings(db)
  const before = new Date(now.getTime() - settings.trashDays * DAY)
  const ids = (await db.select({ id: s.galleryImage.id }).from(s.galleryImage).where(and(eq(s.galleryImage.status, 'deleted'), lt(s.galleryImage.deletedAt, before)))).map(r => r.id)
  if (!ids.length) return 0
  await removeGalleryImages(db, inArray(s.galleryImage.id, ids))
  await db.insert(s.auditLog).values({ actorId: null, action: 'gallery.trashPurge', entity: 'gallery_image', entityId: null, data: { count: ids.length } })
  return ids.length
}

/* ── Datenschutz ───────────────────────────────────────────────────────────── */

/** Für die Auskunft: eigene Uploads, Markierungen, Stimmen, „Gefällt mir“ und Meldungen */
export async function galleryPrivacyRows(db: Db, memberId: number) {
  const [uploads, tags, votes, reports, likes] = await Promise.all([
    db.select({ title: s.galleryImage.title, mission: s.mission.title, at: s.galleryImage.createdAt, status: s.galleryImage.status })
      .from(s.galleryImage).innerJoin(s.mission, eq(s.mission.id, s.galleryImage.missionId)).where(eq(s.galleryImage.uploaderId, memberId)).orderBy(asc(s.galleryImage.createdAt)),
    db.select({ title: s.galleryImage.title, mission: s.mission.title }).from(s.galleryTag)
      .innerJoin(s.galleryImage, eq(s.galleryImage.id, s.galleryTag.imageId)).innerJoin(s.mission, eq(s.mission.id, s.galleryImage.missionId)).where(eq(s.galleryTag.memberId, memberId)),
    db.select({ week: s.galleryVote.week }).from(s.galleryVote).where(eq(s.galleryVote.memberId, memberId)),
    db.select({ reason: s.galleryReport.reason, at: s.galleryReport.createdAt }).from(s.galleryReport).where(eq(s.galleryReport.memberId, memberId)),
    db.select({ n: count() }).from(s.galleryLike).where(eq(s.galleryLike.memberId, memberId)),
  ])
  return { uploads, tags, votes, reports, likes: likes[0]?.n ?? 0 }
}

/** Anzahl eigener Uploads (Löschauftrag: „X Bilder werden mitgelöscht“) */
export async function uploadCount(db: Db, memberId: number): Promise<number> {
  const [r] = await db.select({ n: count() }).from(s.galleryImage).where(eq(s.galleryImage.uploaderId, memberId))
  return r?.n ?? 0
}

/**
 * Vor dem Löschen eines Mitglieds: eigene Uploads mitlöschen, außer bei Einwilligung im Löschantrag. Behaltene Bilder
 * verlieren mit dem Mitglied den Uploader (ON DELETE SET NULL) und sind damit anonym. Markierungen, Stimmen,
 * „Gefällt mir“ und Meldungen fallen mit dem Mitglied weg.
 */
export async function purgeMemberGallery(db: Db, memberId: number, keep: boolean) {
  if (keep) return 0
  return removeGalleryImages(db, eq(s.galleryImage.uploaderId, memberId))
}

/** Bilder samt Bilddaten löschen (die Dateien in `upload` hängen nicht per Cascade am Bild) */
async function removeGalleryImages(db: Db, where: SQL | undefined) {
  const rows = await db.select({ large: s.galleryImage.largeUploadId, thumb: s.galleryImage.thumbUploadId }).from(s.galleryImage).where(where)
  if (!rows.length) return 0
  const [r] = await db.delete(s.galleryImage).where(where)
  await deleteUploads(db, rows.flatMap(x => [x.large, x.thumb]))
  return r.affectedRows
}
