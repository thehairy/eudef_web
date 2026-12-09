/**
 * 07 Changelog als Ausgaben (Patchnotes) mit Eingang aus GitHub.
 * - Ausgabe: Titel, Zusammenfassung, optionales Titelbild und Punkte (Art, Bereich, Text, Sichtbarkeit, PRs, Bild).
 *   Entwurf → sofort, geplant oder „sobald live“ veröffentlicht; Kanäle Glocke, Discord, „Wichtig“ (Pflicht-Bestätigung).
 * - Eingang: Jeder gemergte PR in den Entwicklungszweig landet mit einem Vorschlag (Abschnitt „Für Mitglieder“ der
 *   PR-Beschreibung, sonst der Titel). Übernehmen hängt ihn als Punkt an den Entwurf, „Intern“ blendet ihn aus.
 *   Weitere Repos (Entwicklerportal › GitHub) liefern ihre Änderungen über github_change; ein Punkt verweist auf
 *   Portal-PRs per Nummer (prs) und auf diese Änderungen per ID (changes).
 * Lesen dürfen alle Mitglieder (je Punkt nach Sichtbarkeit), pflegen nur mit „Changelog pflegen“ (changelog.edit).
 */
import { randomBytes } from 'node:crypto'
import { and, asc, desc, eq, inArray, isNotNull, lt, lte, ne, notInArray, schema as s, sql } from '@eudef/db'
import {
  ADMIN_AREAS, adminAreas, areaPermissions, berlinDate, CHANGELOG_LIMITS, CHANGELOG_TYPE_LABELS, CHANGELOG_TYPES, CHANGELOG_VISIBILITY,
  type ChangelogItem, type ChangelogViewer, canSeeChangelogItem, changelogDiscordText, changelogPlainText,
  githubRefLabel, isChangelogImageKey, nextChangelogEdition, normalizeChangelogItems, type PermissionKey,
  PORTAL_REPO_KEY, sortChangelogItems, suggestFromPr, widestVisibility,
} from '@eudef/domain'
import { z } from 'zod'
import { sniffImage } from './briefing-attachments.ts'
import { buildMessage, messageConfig } from './discord-messages.ts'
import { loadStoredSettings } from './discord-settings.ts'
import type { PullEntry } from './github.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers, resolveAudience } from './notifications.ts'
import { storeUpload } from './uploads.ts'
import { enqueuePost } from './outbox.ts'
import type { Db } from './people.ts'

export const CHANGELOG_IMAGE_MAX_BYTES = 3 * 1024 * 1024
/** Erster Abgleich des Eingangs: PRs der letzten 7 Tage, wenn es noch keine Ausgabe gibt */
const INBOX_FIRST_DAYS = 7
const INBOX_SINCE_KEY = 'changelog.inboxSince'

/* ---------- Eingaben ---------- */

const imageKey = z.string().refine(isChangelogImageKey, 'Unbekanntes Bild').nullable()

export const ChangelogItemInput = z.object({
  type: z.enum(CHANGELOG_TYPES),
  area: z.string().trim().min(1, 'Bereich fehlt').max(CHANGELOG_LIMITS.area),
  text: z.string().trim().min(1, 'Text fehlt').max(CHANGELOG_LIMITS.text),
  visibility: z.enum(CHANGELOG_VISIBILITY),
  prs: z.array(z.number().int().positive()).max(30).default([]),
  /** Änderungen aus weiteren Repos (IDs aus github_change) */
  changes: z.array(z.number().int().positive()).max(30).default([]),
  image: imageKey.default(null),
})

export const ChangelogEntryInput = z.object({
  title: z.string().trim().min(1, 'Titel fehlt').max(CHANGELOG_LIMITS.title),
  summary: z.string().trim().max(CHANGELOG_LIMITS.summary).default(''),
  coverImage: imageKey.default(null),
  items: z.array(ChangelogItemInput).max(CHANGELOG_LIMITS.items),
})
export type ChangelogEntryInput = z.input<typeof ChangelogEntryInput>

export const ChangelogChannelsInput = z.object({ bell: z.boolean(), discord: z.boolean(), important: z.boolean() })

export const PublishInput = z.object({
  mode: z.enum(['now', 'scheduled', 'live']),
  /** ISO-Zeitpunkt bei „geplant“ */
  publishAt: z.string().datetime({ offset: true }).optional(),
  channels: ChangelogChannelsInput,
})
export type PublishInput = z.infer<typeof PublishInput>

/* ---------- Lesen ---------- */

type EntryRow = typeof s.changelogEntry.$inferSelect
const DEFAULT_CHANNELS = { bell: true, discord: true, important: false }

function itemsOf(r: EntryRow): ChangelogItem[] {
  return normalizeChangelogItems(r.items, r.tags)
}

function entryView(r: EntryRow) {
  return {
    id: r.id,
    date: r.date,
    edition: r.edition,
    title: r.title,
    summary: r.summary,
    coverImage: isChangelogImageKey(r.coverImage) ? r.coverImage : null,
    status: r.status,
    publishMode: r.publishMode,
    publishAt: r.publishAt?.toISOString() ?? null,
    channels: r.channels ?? DEFAULT_CHANNELS,
    publishedAt: r.publishedAt?.toISOString() ?? null,
    discordPostedAt: r.discordPostedAt?.toISOString() ?? null,
    updatedAt: r.updatedAt.toISOString(),
    items: itemsOf(r),
  }
}
export type ChangelogEntryView = ReturnType<typeof entryView>

/** Rechte, mit denen man irgendeine Seite des Adminpanels öffnen darf */
export const ADMIN_PANEL_PERMISSIONS = [...new Set(ADMIN_AREAS.flatMap(areaPermissions))]

export function changelogViewerOf(permissions: readonly PermissionKey[], isSuperuser: boolean): ChangelogViewer {
  return { admin: adminAreas(permissions, isSuperuser).length > 0, superuser: isSuperuser }
}

/** Veröffentlichte Ausgaben, neueste zuerst, nur mit den Punkten, die die Person sehen darf; ohne sichtbaren Punkt keine Ausgabe */
export async function loadPublishedChangelog(db: Db, viewer: ChangelogViewer) {
  const rows = await db.select().from(s.changelogEntry).where(eq(s.changelogEntry.status, 'published'))
    .orderBy(desc(s.changelogEntry.date), desc(s.changelogEntry.publishedAt), desc(s.changelogEntry.id))
  return rows.map(entryView).map(e => ({ ...e, items: sortChangelogItems(e.items.filter(i => canSeeChangelogItem(i.visibility, viewer))) }))
    .filter(e => e.items.length > 0)
}

export async function loadChangelogSeen(db: Db, memberId: number): Promise<Date | null> {
  const [row] = await db.select().from(s.changelogSeen).where(eq(s.changelogSeen.memberId, memberId))
  return row?.seenAt ?? null
}

/** Besuch vermerken: Was danach erscheint, gilt beim nächsten Besuch als neu */
export async function markChangelogSeen(db: Db, memberId: number, now = new Date()) {
  await db.insert(s.changelogSeen).values({ memberId, seenAt: now }).onDuplicateKeyUpdate({ set: { seenAt: now } })
}

/* ---------- Redaktion ---------- */

async function audit(db: Db, actor: Actor, action: string, id: number, data: Record<string, unknown> = {}) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'changelog', entityId: String(id), data })
}

async function loadRow(db: Db, id: number): Promise<EntryRow> {
  const [row] = await db.select().from(s.changelogEntry).where(eq(s.changelogEntry.id, id))
  if (!row) throw new ServiceError('Ausgabe nicht gefunden.', 404)
  return row
}

/** Entwürfe, geplante und wartende Ausgaben sowie die veröffentlichten (zum Nachbearbeiten) */
export async function loadChangelogEditor(db: Db) {
  const rows = await db.select().from(s.changelogEntry)
    .orderBy(desc(sql`${s.changelogEntry.status} <> 'published'`), desc(s.changelogEntry.date), desc(s.changelogEntry.id))
  const entries = rows.map(entryView)
  return {
    drafts: entries.filter(e => e.status !== 'published'),
    published: entries.filter(e => e.status === 'published'),
    inbox: await loadInbox(db),
    changeRefs: await loadChangeRefs(db, entries.flatMap(e => e.items.flatMap(i => i.changes))),
  }
}

/** Verweise auf Änderungen weiterer Repos zum Anzeigen (Thema, Kürzel, Titel, Link, Live-Stand); gelöschte Repos fehlen */
export async function loadChangeRefs(db: Db, ids: readonly number[]) {
  const want = [...new Set(ids)]
  const out: Record<number, { id: number, repo: string, kind: 'pull' | 'commit', label: string, title: string, url: string, live: boolean }> = {}
  if (!want.length) return out
  const rows = await db.select({ c: s.githubChange }).from(s.githubChange).where(inArray(s.githubChange.id, want))
  for (const { c } of rows) {
    out[c.id] = { id: c.id, repo: String(c.repoId), kind: c.kind, label: githubRefLabel(c.kind, c.ref), title: c.title, url: c.url, live: c.live }
  }
  return out
}

/** Neue, leere Ausgabe als Entwurf */
export async function createChangelogDraft(db: Db, actor: Actor, now = new Date(), title = 'Neue Ausgabe') {
  const [res] = await db.insert(s.changelogEntry).values({
    date: berlinDate(now), title, summary: '', tags: [], items: [], status: 'draft', createdById: actor.id, channels: DEFAULT_CHANNELS,
  })
  await audit(db, actor, 'changelog.create', res.insertId)
  return { id: res.insertId }
}

/** PRs der Ausgabe im Eingang angleichen: genannte gelten als übernommen, entfernte gehen zurück in den Eingang */
async function syncPrLinks(db: Db, entryId: number, items: readonly ChangelogItem[], actor: Actor | null, now: Date) {
  const nums = [...new Set(items.flatMap(i => i.prs))]
  const back = nums.length
    ? and(eq(s.changelogPr.entryId, entryId), notInArray(s.changelogPr.number, nums))
    : eq(s.changelogPr.entryId, entryId)
  await db.update(s.changelogPr).set({ status: 'open', entryId: null, decidedById: null, decidedAt: null }).where(back)
  if (nums.length) {
    await db.update(s.changelogPr).set({ status: 'taken', entryId, decidedById: actor?.id ?? null, decidedAt: now })
      .where(and(inArray(s.changelogPr.number, nums), ne(s.changelogPr.status, 'taken')))
    await db.update(s.changelogPr).set({ entryId }).where(inArray(s.changelogPr.number, nums))
  }
  const ids = [...new Set(items.flatMap(i => i.changes))]
  const backC = ids.length
    ? and(eq(s.githubChange.entryId, entryId), notInArray(s.githubChange.id, ids))
    : eq(s.githubChange.entryId, entryId)
  await db.update(s.githubChange).set({ status: 'open', entryId: null, decidedById: null, decidedAt: null }).where(backC)
  if (ids.length) {
    await db.update(s.githubChange).set({ status: 'taken', entryId, decidedById: actor?.id ?? null, decidedAt: now })
      .where(and(inArray(s.githubChange.id, ids), ne(s.githubChange.status, 'taken')))
    await db.update(s.githubChange).set({ entryId }).where(inArray(s.githubChange.id, ids))
  }
}

async function checkImages(db: Db, keys: readonly (string | null)[]) {
  const want = [...new Set(keys.filter((k): k is string => !!k))]
  if (!want.length) return
  const have = new Set((await db.select({ key: s.upload.key }).from(s.upload).where(and(inArray(s.upload.key, want), eq(s.upload.kind, 'changelog')))).map(r => r.key))
  if (want.some(k => !have.has(k))) throw new ServiceError('Ein Bild fehlt. Bitte erneut hochladen.', 400)
}

/** Ausgabe speichern (Entwurf oder schon veröffentlicht; Veröffentlichte bleiben veröffentlicht, ohne neue Benachrichtigung) */
export async function saveChangelogEntry(db: Db, actor: Actor, id: number, raw: ChangelogEntryInput, now = new Date()) {
  const input = ChangelogEntryInput.parse(raw)
  await loadRow(db, id)
  const items = normalizeChangelogItems(input.items)
  await checkImages(db, [input.coverImage, ...items.map(i => i.image)])
  await db.update(s.changelogEntry).set({ title: input.title, summary: input.summary, coverImage: input.coverImage, items }).where(eq(s.changelogEntry.id, id))
  await syncPrLinks(db, id, items, actor, now)
  await audit(db, actor, 'changelog.update', id, { title: input.title })
  return { id }
}

export async function deleteChangelogEntry(db: Db, actor: Actor, id: number) {
  const row = await loadRow(db, id)
  await db.update(s.changelogPr).set({ status: 'open', entryId: null, decidedById: null, decidedAt: null }).where(eq(s.changelogPr.entryId, id))
  await db.update(s.githubChange).set({ status: 'open', entryId: null, decidedById: null, decidedAt: null }).where(eq(s.githubChange.entryId, id))
  await db.delete(s.changelogEntry).where(eq(s.changelogEntry.id, id))
  await audit(db, actor, 'changelog.delete', id, { title: row.title })
  return { ok: true }
}

export interface PublishContext {
  siteUrl: string
  /** Sind alle PRs ausgerollt? null = unbekannt (GitHub nicht erreichbar oder nicht eingerichtet) */
  allLive: (prs: number[]) => Promise<boolean | null>
}

/** Sind alle verknüpften Änderungen weiterer Repos live (Stand des Minutentakts)? Gelöschte Repos zählen nicht mit. */
async function changesLive(db: Db, ids: readonly number[]): Promise<boolean> {
  if (!ids.length) return true
  const rows = await db.select({ live: s.githubChange.live }).from(s.githubChange).where(inArray(s.githubChange.id, [...ids]))
  return rows.every(r => r.live)
}

/** Alles Verknüpfte live? Portal-PRs über GitHub, weitere Repos über den gespeicherten Stand */
async function itemsLive(db: Db, items: readonly ChangelogItem[], ctx: PublishContext): Promise<boolean> {
  const prs = [...new Set(items.flatMap(i => i.prs))]
  if (prs.length && (await ctx.allLive(prs)) !== true) return false
  return changesLive(db, items.flatMap(i => i.changes))
}

/**
 * Veröffentlichen: sofort, zu einem Zeitpunkt oder sobald alle verknüpften PRs live sind (ohne PRs: sofort).
 * Geplante und wartende Ausgaben veröffentlicht der Minutentakt.
 */
export async function publishChangelogEntry(db: Db, actor: Actor, id: number, raw: PublishInput, ctx: PublishContext, now = new Date()) {
  const input = PublishInput.parse(raw)
  const row = await loadRow(db, id)
  if (row.status === 'published') throw new ServiceError('Die Ausgabe ist schon veröffentlicht.', 409)
  const items = itemsOf(row)
  if (!items.length) throw new ServiceError('Die Ausgabe hat noch keinen Punkt.', 400)
  if (row.title.trim() === '' || row.title === 'Neue Ausgabe') throw new ServiceError('Bitte einen Titel vergeben.', 400)
  const base = { publishMode: input.mode, channels: input.channels }
  if (input.mode === 'scheduled') {
    const at = input.publishAt ? new Date(input.publishAt) : null
    if (!at || Number.isNaN(at.getTime())) throw new ServiceError('Bitte einen Zeitpunkt wählen.', 400)
    if (at.getTime() <= now.getTime()) throw new ServiceError('Der Zeitpunkt liegt in der Vergangenheit.', 400)
    await db.update(s.changelogEntry).set({ ...base, status: 'scheduled', publishAt: at, date: berlinDate(at) }).where(eq(s.changelogEntry.id, id))
    await audit(db, actor, 'changelog.schedule', id, { at: at.toISOString() })
    return { status: 'scheduled' as const }
  }
  if (input.mode === 'live' && !(await itemsLive(db, items, ctx))) {
    await db.update(s.changelogEntry).set({ ...base, status: 'waiting_live', publishAt: null }).where(eq(s.changelogEntry.id, id))
    await audit(db, actor, 'changelog.wait_live', id, { prs: [...new Set(items.flatMap(i => i.prs))], changes: [...new Set(items.flatMap(i => i.changes))] })
    return { status: 'waiting_live' as const }
  }
  await db.update(s.changelogEntry).set(base).where(eq(s.changelogEntry.id, id))
  await publishNow(db, id, ctx.siteUrl, now, actor)
  return { status: 'published' as const }
}

/** Geplant oder wartend → zurück zum Entwurf */
export async function unscheduleChangelogEntry(db: Db, actor: Actor, id: number) {
  const row = await loadRow(db, id)
  if (row.status !== 'scheduled' && row.status !== 'waiting_live') throw new ServiceError('Die Ausgabe ist weder geplant noch wartend.', 409)
  await db.update(s.changelogEntry).set({ status: 'draft', publishAt: null }).where(eq(s.changelogEntry.id, id))
  await audit(db, actor, 'changelog.unschedule', id)
  return { ok: true }
}

/** Veröffentlichte Ausgabe zurück zum Entwurf (z. B. versehentlich veröffentlicht); Glocke und Discord bleiben, wie sie sind */
export async function unpublishChangelogEntry(db: Db, actor: Actor, id: number) {
  const row = await loadRow(db, id)
  if (row.status !== 'published') throw new ServiceError('Die Ausgabe ist nicht veröffentlicht.', 409)
  await db.update(s.changelogEntry).set({ status: 'draft', publishAt: null }).where(eq(s.changelogEntry.id, id))
  await audit(db, actor, 'changelog.unpublish', id)
  return { ok: true }
}

async function audienceFor(db: Db, items: readonly ChangelogItem[]): Promise<number[]> {
  const widest = widestVisibility(items)
  if (widest === 'all') return resolveAudience(db, null)
  if (widest === 'admin') return resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: ADMIN_PANEL_PERMISSIONS })
  if (widest === 'superuser') {
    const active = new Set(await resolveAudience(db, null))
    const rows = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.isSuperuser, true))
    return rows.map(r => r.id).filter(id => active.has(id))
  }
  return []
}

/** Veröffentlichen: Ausgabe-Nummer, Tag, Glocke, Discord (Fehler dort verhindern das Veröffentlichen nie) */
async function publishNow(db: Db, id: number, siteUrl: string, now: Date, actor: Actor | null) {
  const row = await loadRow(db, id)
  const date = berlinDate(now)
  const editions = (await db.select({ e: s.changelogEntry.edition }).from(s.changelogEntry).where(isNotNull(s.changelogEntry.edition))).map(r => r.e)
  const edition = row.edition ?? nextChangelogEdition(date, editions)
  await db.update(s.changelogEntry).set({ status: 'published', publishedAt: now, date, edition, publishAt: null }).where(eq(s.changelogEntry.id, id))
  const items = itemsOf(row)
  const channels = row.channels ?? DEFAULT_CHANNELS
  if (channels.bell || channels.important) {
    const ids = await audienceFor(db, items)
    const first = items.find(i => i.visibility === 'all') ?? items[0]
    const body = row.summary || (first ? changelogPlainText(first.text) : '')
    await notifyMembers(db, ids, {
      title: `Changelog: ${row.title}`.slice(0, 160),
      body: body.slice(0, 2000),
      link: `/portal/changelog#ausgabe-${id}`,
      requiresAck: channels.important,
      dedupeKey: `changelog:${id}`,
    }, now)
  }
  if (channels.discord) {
    try {
      await queueChangelogPost(db, { ...row, edition, date }, siteUrl, now)
    }
    catch (e) {
      // Discord nicht eingerichtet oder ohne Punkte für alle: im Portal ist die Ausgabe trotzdem veröffentlicht
      if (!(e instanceof ServiceError)) throw e
    }
  }
  if (actor) await audit(db, actor, 'changelog.publish', id, { edition })
  else await db.insert(s.auditLog).values({ actorId: null, action: 'changelog.publish', entity: 'changelog', entityId: String(id), data: { edition, auto: true } })
}

/* ---------- Discord ---------- */

/** Platzhalter einer Ausgabe für die Vorlage „Changelog“: nur Punkte für alle, nach Art gruppiert, Portal-Links absolut */
export function changelogVars(e: { title: string, summary: string, edition: string | null, date: string, items: ChangelogItem[], coverImage: string | null }, siteUrl: string): Record<string, string> {
  const base = siteUrl.replace(/\/+$/, '')
  const visible = sortChangelogItems(e.items.filter(i => i.visibility === 'all'))
  const parts: string[] = []
  if (e.summary) parts.push(e.summary)
  for (const t of CHANGELOG_TYPES) {
    const list = visible.filter(i => i.type === t)
    if (!list.length) continue
    parts.push(`**${CHANGELOG_TYPE_LABELS[t]}**\n${list.map(i => `• ${i.area}: ${changelogDiscordText(i.text, base)}`).join('\n')}`)
  }
  const text = parts.join('\n\n')
  const [y, m, d] = e.date.split('-')
  return {
    titel: e.title.slice(0, 256),
    inhalt: text.length > 3900 ? `${text.slice(0, 3890)}\n…` : text,
    ausgabe: e.edition ? `Ausgabe ${e.edition}` : '',
    datum: `${d}.${m}.${y}`,
    fusszeile: [e.edition ? `Ausgabe ${e.edition}` : '', `${d}.${m}.${y}`].filter(Boolean).join(' · '),
    bild: base && e.coverImage ? `${base}/api/changelog/images/${e.coverImage}` : '',
    link: base ? `${base}/portal/changelog` : '',
  }
}

async function queueChangelogPost(db: Db, row: EntryRow, siteUrl: string, now: Date) {
  const st = await loadStoredSettings(db)
  if (!st.enabled) throw new ServiceError('Discord ist im Adminpanel ausgeschaltet.', 409)
  const tpl = await messageConfig(db, 'portal.changelog')
  const channelId = tpl?.channelId || st.changelog.channelId
  if (!tpl || !channelId) throw new ServiceError('Changelog-Posts sind im Adminpanel unter Verbindungen → Discord nicht eingerichtet.', 409)
  const items = itemsOf(row)
  if (!items.some(i => i.visibility === 'all')) throw new ServiceError('Die Ausgabe hat keinen Punkt für alle; auf Discord erscheinen nur solche.', 409)
  await enqueuePost(db, {
    target: 'changelog',
    channelId,
    message: buildMessage(tpl, changelogVars({ ...row, coverImage: isChangelogImageKey(row.coverImage) ? row.coverImage : null, items }, siteUrl), { pingRoleId: st.changelog.pingRoleId || undefined }),
    changelogId: row.id,
  }, now)
}

/** „Auf Discord posten“ von Hand (auch erneut) */
export async function postChangelogToDiscord(db: Db, actor: Actor, id: number, siteUrl: string, now = new Date()) {
  const row = await loadRow(db, id)
  if (row.status !== 'published') throw new ServiceError('Erst veröffentlichen, dann auf Discord posten.', 409)
  await queueChangelogPost(db, row, siteUrl, now)
  await audit(db, actor, 'changelog.discord', id, { title: row.title })
  return { queued: true }
}

/* ---------- Eingang ---------- */

async function loadInbox(db: Db) {
  const rows = await db.select({
    pr: s.changelogPr,
    edition: s.changelogEntry.edition,
    entryTitle: s.changelogEntry.title,
    entryStatus: s.changelogEntry.status,
  }).from(s.changelogPr).leftJoin(s.changelogEntry, eq(s.changelogEntry.id, s.changelogPr.entryId))
    .orderBy(desc(s.changelogPr.mergedAt)).limit(300)
  const portal = rows.map(r => ({
    key: `p:${r.pr.number}`,
    repo: PORTAL_REPO_KEY,
    label: `#${r.pr.number}`,
    number: r.pr.number as number | null,
    change: null as number | null,
    title: r.pr.title,
    author: r.pr.author,
    url: r.pr.url,
    mergedAt: r.pr.mergedAt.toISOString(),
    suggestion: r.pr.suggestion,
    type: r.pr.type,
    area: r.pr.area,
    visibility: r.pr.visibility,
    fromSection: r.pr.fromSection,
    status: r.pr.status,
    entryId: r.pr.entryId,
    entry: r.pr.entryId ? { edition: r.edition, title: r.entryTitle ?? '', status: r.entryStatus } : null,
  }))
  const extra = (await db.select({
    c: s.githubChange,
    edition: s.changelogEntry.edition,
    entryTitle: s.changelogEntry.title,
    entryStatus: s.changelogEntry.status,
  }).from(s.githubChange).leftJoin(s.changelogEntry, eq(s.changelogEntry.id, s.githubChange.entryId))
    .orderBy(desc(s.githubChange.mergedAt)).limit(300)).map(r => ({
    key: `c:${r.c.id}`,
    repo: String(r.c.repoId),
    label: githubRefLabel(r.c.kind, r.c.ref),
    number: null as number | null,
    change: r.c.id as number | null,
    title: r.c.title,
    author: r.c.author,
    url: r.c.url,
    mergedAt: r.c.mergedAt.toISOString(),
    suggestion: r.c.suggestion,
    type: r.c.type,
    area: r.c.area,
    visibility: r.c.visibility,
    fromSection: r.c.fromSection,
    status: r.c.status,
    entryId: r.c.entryId,
    entry: r.c.entryId ? { edition: r.edition, title: r.entryTitle ?? '', status: r.entryStatus } : null,
  }))
  const view = [...portal, ...extra].sort((a, b) => b.mergedAt.localeCompare(a.mergedAt))
  return { open: view.filter(v => v.status === 'open').slice(0, 300), decided: view.filter(v => v.status !== 'open').slice(0, 50) }
}

/** Ab wann gemergte PRs in den Eingang kommen: beim ersten Abgleich ab der letzten Ausgabe, sonst die letzten 7 Tage */
async function inboxSince(db: Db, now: Date): Promise<Date> {
  const [row] = await db.select().from(s.setting).where(eq(s.setting.key, INBOX_SINCE_KEY))
  if (typeof row?.value === 'string' && !Number.isNaN(Date.parse(row.value))) return new Date(row.value)
  const [last] = await db.select({ at: s.changelogEntry.publishedAt }).from(s.changelogEntry)
    .where(eq(s.changelogEntry.status, 'published')).orderBy(desc(s.changelogEntry.publishedAt)).limit(1)
  const since = last?.at ?? new Date(now.getTime() - INBOX_FIRST_DAYS * 86_400_000)
  await db.insert(s.setting).values({ key: INBOX_SINCE_KEY, value: since.toISOString() }).onDuplicateKeyUpdate({ set: { key: INBOX_SINCE_KEY } })
  return since
}

function inboxRow(p: PullEntry) {
  const sug = suggestFromPr(p.title, p.body)
  return {
    number: p.number,
    title: p.title.slice(0, 255),
    author: p.author.slice(0, 64),
    url: p.url.slice(0, 255),
    mergedAt: new Date(p.mergedAt),
    suggestion: sug.text.slice(0, CHANGELOG_LIMITS.text) || p.title.slice(0, 255),
    type: sug.type,
    area: sug.area,
    visibility: sug.visibility,
    fromSection: sug.fromSection,
    // „Für Mitglieder: intern“ (nur Tests, Doku …) landet gleich bei den internen
    status: sug.internal ? 'internal' as const : 'open' as const,
  }
}

/** Neue gemergte PRs in den Eingang übernehmen (bekannte bleiben, wie sie sind) */
export async function syncChangelogInbox(db: Db, pulls: readonly PullEntry[], now = new Date()) {
  const since = await inboxSince(db, now)
  const fresh = pulls.filter(p => new Date(p.mergedAt).getTime() >= since.getTime())
  if (!fresh.length) return 0
  const known = new Set((await db.select({ n: s.changelogPr.number }).from(s.changelogPr).where(inArray(s.changelogPr.number, fresh.map(p => p.number)))).map(r => r.n))
  const add = fresh.filter(p => !known.has(p.number)).map(inboxRow)
  if (add.length) await db.insert(s.changelogPr).values(add).onDuplicateKeyUpdate({ set: { number: sql`number` } })
  return add.length
}

/** PR aus 07.1 in den Eingang holen, auch wenn er älter als der Abgleich ist */
export async function ensureInboxPull(db: Db, pull: PullEntry) {
  await db.insert(s.changelogPr).values({ ...inboxRow(pull), status: 'open' }).onDuplicateKeyUpdate({ set: { number: sql`number` } })
}

/** Verweis auf einen Eintrag im Eingang: Portal-PR (number) oder Änderung eines weiteren Repos (change) */
const InboxRef = {
  number: z.number().int().positive().optional(),
  change: z.number().int().positive().optional(),
}

export const InboxAction = z.discriminatedUnion('op', [
  /** Als neuen Punkt an eine Ausgabe hängen (ohne Ausgabe: an den neuesten Entwurf, sonst neuer Entwurf) */
  z.object({
    op: z.literal('take'),
    ...InboxRef,
    entryId: z.number().int().positive().optional(),
    item: ChangelogItemInput.omit({ prs: true, changes: true, image: true }).optional(),
  }),
  /** Zu einem bestehenden Punkt einer Ausgabe dazunehmen (zusammenfassen) */
  z.object({ op: z.literal('attach'), ...InboxRef, entryId: z.number().int().positive(), index: z.number().int().min(0) }),
  /** Intern: erscheint nicht im Changelog */
  z.object({
    op: z.literal('internal'),
    numbers: z.array(z.number().int().positive()).max(300).default([]),
    changes: z.array(z.number().int().positive()).max(300).default([]),
  }),
  /** Zurück in den Eingang (aus „Intern“ oder aus einer Ausgabe; der Punkt in der Ausgabe bleibt ohne diesen Verweis) */
  z.object({ op: z.literal('reopen'), ...InboxRef }),
])
export type InboxAction = z.input<typeof InboxAction>

async function targetDraft(db: Db, actor: Actor, entryId: number | undefined, now: Date): Promise<EntryRow> {
  if (entryId) return loadRow(db, entryId)
  // Ohne Ziel: zuletzt bearbeiteter eigener Entwurf, sonst irgendeiner, sonst ein neuer
  const order = [desc(s.changelogEntry.updatedAt), desc(s.changelogEntry.id)] as const
  const [own] = await db.select().from(s.changelogEntry)
    .where(and(eq(s.changelogEntry.status, 'draft'), eq(s.changelogEntry.createdById, actor.id))).orderBy(...order).limit(1)
  if (own) return own
  const [draft] = await db.select().from(s.changelogEntry).where(eq(s.changelogEntry.status, 'draft')).orderBy(...order).limit(1)
  if (draft) return draft
  const { id } = await createChangelogDraft(db, actor, now)
  return loadRow(db, id)
}

/** Eintrag im Eingang, egal aus welchem Repo: Vorschlag, Stand und wie er in einem Punkt steht */
interface InboxEntry {
  label: string
  type: ChangelogItem['type']
  area: string
  suggestion: string
  visibility: ChangelogItem['visibility']
  status: 'open' | 'taken' | 'internal'
  entryId: number | null
  /** in einem Punkt vermerken bzw. daraus entfernen */
  add: (it: ChangelogItem) => void
  drop: (it: ChangelogItem) => ChangelogItem
  setState: (set: { status: 'open' | 'taken' | 'internal', entryId: number | null, decidedById: number | null, decidedAt: Date | null }) => Promise<void>
}

async function loadInboxEntry(db: Db, ref: { number?: number, change?: number }): Promise<InboxEntry> {
  if (ref.number) {
    const n = ref.number
    const [pr] = await db.select().from(s.changelogPr).where(eq(s.changelogPr.number, n))
    if (!pr) throw new ServiceError(`PR #${n} ist nicht im Eingang.`, 404)
    return {
      ...pr,
      label: `#${n}`,
      add: it => void (it.prs = [...new Set([...it.prs, n])]),
      drop: it => ({ ...it, prs: it.prs.filter(x => x !== n) }),
      setState: async (set) => {
        await db.update(s.changelogPr).set(set).where(eq(s.changelogPr.number, n))
      },
    }
  }
  if (ref.change) {
    const id = ref.change
    const [c] = await db.select().from(s.githubChange).where(eq(s.githubChange.id, id))
    if (!c) throw new ServiceError('Diese Änderung ist nicht im Eingang.', 404)
    return {
      ...c,
      label: githubRefLabel(c.kind, c.ref),
      add: it => void (it.changes = [...new Set([...it.changes, id])]),
      drop: it => ({ ...it, changes: it.changes.filter(x => x !== id) }),
      setState: async (set) => {
        await db.update(s.githubChange).set(set).where(eq(s.githubChange.id, id))
      },
    }
  }
  throw new ServiceError('PR oder Änderung fehlt.', 400)
}

async function writeItems(db: Db, id: number, items: ChangelogItem[]) {
  await db.update(s.changelogEntry).set({ items }).where(eq(s.changelogEntry.id, id))
}

export async function changelogInboxAction(db: Db, actor: Actor, raw: InboxAction, now = new Date()) {
  const a = InboxAction.parse(raw)
  if (a.op === 'internal') {
    if (!a.numbers.length && !a.changes.length) throw new ServiceError('Nichts ausgewählt.', 400)
    const set = { status: 'internal' as const, decidedById: actor.id, decidedAt: now }
    if (a.numbers.length) await db.update(s.changelogPr).set(set).where(and(inArray(s.changelogPr.number, a.numbers), eq(s.changelogPr.status, 'open')))
    if (a.changes.length) await db.update(s.githubChange).set(set).where(and(inArray(s.githubChange.id, a.changes), eq(s.githubChange.status, 'open')))
    await db.insert(s.auditLog).values({ actorId: actor.id, action: 'changelog.inbox_internal', entity: 'changelog', entityId: '0', data: { numbers: a.numbers, changes: a.changes } })
    return { ok: true }
  }
  const e = await loadInboxEntry(db, a)
  if (a.op === 'reopen') {
    if (e.status === 'taken' && e.entryId) {
      const row = await loadRow(db, e.entryId)
      await writeItems(db, row.id, itemsOf(row).map(e.drop))
    }
    await e.setState({ status: 'open', entryId: null, decidedById: null, decidedAt: null })
    return { ok: true }
  }
  if (e.status === 'taken') throw new ServiceError(`${e.label} steht schon in einer Ausgabe.`, 409)
  const row = await targetDraft(db, actor, a.entryId, now)
  const items = itemsOf(row)
  if (a.op === 'take') {
    const it = a.item ?? { type: e.type, area: e.area, text: e.suggestion, visibility: e.visibility }
    const item: ChangelogItem = { type: it.type, area: it.area.trim().slice(0, CHANGELOG_LIMITS.area), text: it.text.trim(), visibility: it.visibility, prs: [], changes: [], image: null }
    e.add(item)
    items.push(item)
  }
  else {
    const target = items[a.index]
    if (!target) throw new ServiceError('Diesen Punkt gibt es in der Ausgabe nicht.', 404)
    e.add(target)
  }
  if (items.length > CHANGELOG_LIMITS.items) throw new ServiceError(`Höchstens ${CHANGELOG_LIMITS.items} Punkte je Ausgabe.`, 400)
  await writeItems(db, row.id, items)
  await e.setState({ status: 'taken', entryId: row.id, decidedById: actor.id, decidedAt: now })
  await audit(db, actor, `changelog.inbox_${a.op}`, row.id, a.number ? { pr: a.number } : { change: a.change })
  return { entryId: row.id }
}

/** Stand je PR für 07.1: offen, intern oder in welcher Ausgabe */
export async function changelogStateOfPulls(db: Db, numbers: readonly number[]) {
  if (!numbers.length) return new Map<number, { status: 'open' | 'taken' | 'internal', entryId: number | null, edition: string | null, entryStatus: string | null }>()
  const rows = await db.select({ number: s.changelogPr.number, status: s.changelogPr.status, entryId: s.changelogPr.entryId, edition: s.changelogEntry.edition, entryStatus: s.changelogEntry.status })
    .from(s.changelogPr).leftJoin(s.changelogEntry, eq(s.changelogEntry.id, s.changelogPr.entryId))
    .where(inArray(s.changelogPr.number, [...numbers]))
  return new Map(rows.map(r => [r.number, { status: r.status, entryId: r.entryId, edition: r.edition, entryStatus: r.entryStatus }]))
}

/* ---------- Minutentakt ---------- */

/** Geplante Ausgaben zu ihrem Zeitpunkt, wartende sobald ihre PRs live sind */
export async function publishDueChangelog(db: Db, ctx: PublishContext, now = new Date()) {
  let published = 0
  const due = await db.select({ id: s.changelogEntry.id }).from(s.changelogEntry)
    .where(and(eq(s.changelogEntry.status, 'scheduled'), lte(s.changelogEntry.publishAt, now)))
  for (const r of due) {
    await publishNow(db, r.id, ctx.siteUrl, now, null)
    published++
  }
  const waiting = await db.select().from(s.changelogEntry).where(eq(s.changelogEntry.status, 'waiting_live')).orderBy(asc(s.changelogEntry.id))
  for (const r of waiting) {
    if (!(await itemsLive(db, itemsOf(r), ctx))) continue
    await publishNow(db, r.id, ctx.siteUrl, now, null)
    published++
  }
  return published
}

/* ---------- Bilder ---------- */

export async function uploadChangelogImage(db: Db, actor: Actor, base64: string) {
  const buf = Buffer.from(base64, 'base64')
  if (!buf.length) throw new ServiceError('Bitte ein Bild wählen.', 400)
  if (buf.length > CHANGELOG_IMAGE_MAX_BYTES) throw new ServiceError('Das Bild ist größer als 3 MB.', 400)
  const mime = sniffImage(buf)
  if (!mime) throw new ServiceError('Bitte ein Bild wählen (PNG, JPG oder WebP).', 400)
  const key = randomBytes(16).toString('hex')
  await storeUpload(db, { kind: 'changelog', key, mime, data: buf, uploadedById: actor.id })
  return { key }
}

export async function loadChangelogImage(db: Db, key: string) {
  if (!isChangelogImageKey(key)) return null
  const [row] = await db.select({ mime: s.upload.mime, data: s.upload.data }).from(s.upload).where(and(eq(s.upload.key, key), eq(s.upload.kind, 'changelog')))
  return row ?? null
}

/** Hochgeladene Bilder, die keine Ausgabe mehr nutzt, nach einem Tag Schonfrist löschen */
export async function purgeChangelogImages(db: Db, now = new Date()) {
  const rows = await db.select({ cover: s.changelogEntry.coverImage, items: s.changelogEntry.items, tags: s.changelogEntry.tags }).from(s.changelogEntry)
  const used = new Set<string>()
  for (const r of rows) {
    if (r.cover) used.add(r.cover)
    for (const i of normalizeChangelogItems(r.items, r.tags)) if (i.image) used.add(i.image)
  }
  const cutoff = new Date(now.getTime() - 86_400_000)
  const old = and(eq(s.upload.kind, 'changelog'), lt(s.upload.createdAt, cutoff))
  const [res] = await db.delete(s.upload).where(used.size ? and(old, notInArray(s.upload.key, [...used])) : old)
  return res.affectedRows
}
