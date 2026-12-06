/**
 * Landingpage-Baukasten (06.10, Recht `landing.edit`): Entwurf, Veröffentlichen, Versionen, Bilder.
 * Die Regeln (Katalog, Bereinigen, Prüfliste, Sichtbarkeit) stehen in @eudef/domain landing.ts.
 *
 * - Entwurf: Einstellung `landing.draft` (ganze Seite). Ohne Entwurf ist der Entwurf = die öffentliche Seite.
 * - Öffentlich: neueste Zeile in `landing_version`; ohne Zeile der Startstand aus dem Code.
 * - Bilder: `landing_image`; nicht mehr genutzte verschwinden beim Veröffentlichen (nach einem Tag Schonfrist).
 */
import { and, desc, eq, inArray, lt, notInArray, schema as s, sql } from '@eudef/db'
import {
  berlinDate, defaultLandingPage, landingImageIds, landingIssues, type LandingPage, normalizeLandingPage, visibleLandingBlocks,
} from '@eudef/domain'
import { sniffImage } from './briefing-attachments.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export const LANDING_DRAFT_KEY = 'landing.draft'
export const LANDING_IMAGE_MAX_BYTES = 3 * 1024 * 1024
/** So viele Veröffentlichungen bleiben zum Wiederherstellen erhalten */
export const LANDING_VERSIONS_KEPT = 50
const IMAGE_GRACE_MS = 24 * 60 * 60 * 1000

async function audit(db: Db, actor: Actor, action: string, entityId: number | null, data: Record<string, unknown> = {}) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'landing', entityId: entityId === null ? null : String(entityId), data })
}

export function landingToday(now = new Date()): string {
  return berlinDate(now)
}

/** Öffentliche Seite: neueste Veröffentlichung oder Startstand */
export async function loadPublishedLanding(db: Db): Promise<{ page: LandingPage, versionId: number | null, publishedAt: Date | null }> {
  const [row] = await db.select({ id: s.landingVersion.id, content: s.landingVersion.content, at: s.landingVersion.publishedAt })
    .from(s.landingVersion).orderBy(desc(s.landingVersion.id)).limit(1)
  if (!row) return { page: defaultLandingPage(), versionId: null, publishedAt: null }
  return { page: normalizeLandingPage(row.content), versionId: row.id, publishedAt: row.at }
}

async function loadDraftRow(db: Db) {
  const [row] = await db.select({ value: s.setting.value, at: s.setting.updatedAt, by: s.member.callsign })
    .from(s.setting).leftJoin(s.member, eq(s.member.id, s.setting.updatedById)).where(eq(s.setting.key, LANDING_DRAFT_KEY))
  return row ?? null
}

/** Alles für den Editor: Entwurf, öffentliche Seite, Versionen, Prüfliste */
export async function landingAdminData(db: Db, now = new Date()) {
  const [published, draftRow, versions] = await Promise.all([
    loadPublishedLanding(db),
    loadDraftRow(db),
    db.select({ id: s.landingVersion.id, at: s.landingVersion.publishedAt, note: s.landingVersion.note, by: s.member.callsign })
      .from(s.landingVersion).leftJoin(s.member, eq(s.member.id, s.landingVersion.publishedById))
      .orderBy(desc(s.landingVersion.id)).limit(LANDING_VERSIONS_KEPT),
  ])
  const draft = draftRow ? normalizeLandingPage(draftRow.value) : published.page
  const today = landingToday(now)
  return {
    today,
    draft,
    published: published.page,
    hasDraft: !!draftRow && JSON.stringify(draft) !== JSON.stringify(published.page),
    draftSavedAt: draftRow?.at ?? null,
    draftSavedBy: draftRow?.by ?? null,
    publishedVersionId: published.versionId,
    publishedAt: published.publishedAt,
    versions,
    issues: landingIssues(draft, today),
  }
}

/** Entwurf speichern (Autosave im Editor). Prüft nichts außer der Form; Fehler meldet die Prüfliste. */
export async function saveLandingDraft(db: Db, actor: Actor, raw: unknown) {
  const page = normalizeLandingPage(raw)
  const ids = landingImageIds(page)
  if (ids.length) {
    const have = new Set((await db.select({ id: s.landingImage.id }).from(s.landingImage).where(inArray(s.landingImage.id, ids))).map(r => r.id))
    for (const b of page.blocks) {
      if (b.f.img && !have.has(Number(b.f.img))) b.f.img = ''
      for (const it of b.items) if (it.img && !have.has(Number(it.img))) it.img = ''
    }
  }
  await db.insert(s.setting).values({ key: LANDING_DRAFT_KEY, value: page, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value: page, updatedById: actor.id } })
  return { draft: page, issues: landingIssues(page, landingToday()) }
}

/** Entwurf verwerfen: zurück auf die öffentliche Seite */
export async function discardLandingDraft(db: Db, actor: Actor) {
  await db.delete(s.setting).where(eq(s.setting.key, LANDING_DRAFT_KEY))
  await audit(db, actor, 'landing.discard', null)
}

/** Entwurf veröffentlichen; Fehler der Prüfliste sperren */
export async function publishLanding(db: Db, actor: Actor, now = new Date()) {
  const draftRow = await loadDraftRow(db)
  const page = draftRow ? normalizeLandingPage(draftRow.value) : (await loadPublishedLanding(db)).page
  const errors = landingIssues(page, landingToday(now)).filter(i => i.level === 'error')
  if (errors.length) {
    throw new ServiceError(`Noch ${errors.length === 1 ? 'ein Fehler' : `${errors.length} Fehler`} in der Prüfliste: ${errors.slice(0, 3).map(e => e.text).join(' · ')}`, 400)
  }
  const note = (draftRow?.value as { restoredFrom?: unknown } | null)?.restoredFrom ? `Wiederhergestellt aus Version ${Number((draftRow!.value as { restoredFrom: number }).restoredFrom)}` : ''
  const [res] = await db.insert(s.landingVersion).values({ content: page, note, publishedById: actor.id })
  await db.delete(s.setting).where(eq(s.setting.key, LANDING_DRAFT_KEY))
  await audit(db, actor, 'landing.publish', res.insertId, { blocks: page.blocks.length })
  await pruneLanding(db, now)
  return { versionId: res.insertId }
}

/** Ältere Version als Entwurf laden (veröffentlicht wird erst mit „Veröffentlichen“) */
export async function restoreLandingVersion(db: Db, actor: Actor, id: number) {
  const [row] = await db.select({ content: s.landingVersion.content }).from(s.landingVersion).where(eq(s.landingVersion.id, id))
  if (!row) throw new ServiceError('Version nicht gefunden.', 404)
  const page = { ...normalizeLandingPage(row.content), restoredFrom: id }
  await db.insert(s.setting).values({ key: LANDING_DRAFT_KEY, value: page, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value: page, updatedById: actor.id } })
  await audit(db, actor, 'landing.restore', id)
}

/** Alte Versionen über die Aufbewahrung hinaus und Bilder, die nirgends mehr vorkommen, entfernen */
async function pruneLanding(db: Db, now: Date) {
  const keep = await db.select({ id: s.landingVersion.id, content: s.landingVersion.content })
    .from(s.landingVersion).orderBy(desc(s.landingVersion.id)).limit(LANDING_VERSIONS_KEPT)
  const oldest = keep.at(-1)?.id
  if (oldest && keep.length >= LANDING_VERSIONS_KEPT) await db.delete(s.landingVersion).where(lt(s.landingVersion.id, oldest))
  const draftRow = await loadDraftRow(db)
  const used = new Set<number>()
  for (const v of keep) for (const id of landingImageIds(normalizeLandingPage(v.content))) used.add(id)
  if (draftRow) for (const id of landingImageIds(normalizeLandingPage(draftRow.value))) used.add(id)
  const cutoff = new Date(now.getTime() - IMAGE_GRACE_MS)
  const cond = used.size ? and(lt(s.landingImage.createdAt, cutoff), notInArray(s.landingImage.id, [...used])) : lt(s.landingImage.createdAt, cutoff)
  await db.delete(s.landingImage).where(cond)
}

/** Bild hochladen: PNG, JPG oder WebP bis 3 MB; liefert die ID für Bildfelder */
export async function uploadLandingImage(db: Db, actor: Actor, base64: string) {
  const buf = Buffer.from(base64, 'base64')
  if (!buf.length) throw new ServiceError('Bitte ein Bild wählen.', 400)
  if (buf.length > LANDING_IMAGE_MAX_BYTES) throw new ServiceError('Das Bild ist größer als 3 MB.', 400)
  const mime = sniffImage(buf)
  if (!mime) throw new ServiceError('Bitte ein Bild wählen (PNG, JPG oder WebP).', 400)
  const [res] = await db.insert(s.landingImage).values({ mime, bytes: buf.length, data: buf.toString('base64'), uploadedById: actor.id })
  await audit(db, actor, 'landing.image', res.insertId, { mime, bytes: buf.length })
  return { id: res.insertId }
}

export async function loadLandingImage(db: Db, id: number) {
  const [row] = await db.select({ mime: s.landingImage.mime, data: s.landingImage.data }).from(s.landingImage).where(eq(s.landingImage.id, id))
  return row ?? null
}

/** Öffentliche Sicht: nur heute sichtbare Bausteine für Gäste bzw. Mitglieder */
export async function publicLanding(db: Db, opts: { member: boolean, now?: Date }) {
  const { page } = await loadPublishedLanding(db)
  return { blocks: visibleLandingBlocks(page, { member: opts.member, today: landingToday(opts.now) }) }
}

/** Anzahl veröffentlichter Versionen (für Tests und die Übersicht) */
export async function landingVersionCount(db: Db) {
  const [row] = await db.select({ n: sql<number>`count(*)` }).from(s.landingVersion)
  return Number(row?.n ?? 0)
}
