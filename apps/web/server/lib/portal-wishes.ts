/**
 * Feedback & Wünsche zum Portal als Tickets. Jedes freigeschaltete Mitglied reicht über den Knopf im Seitenkopf einen
 * Wunsch (WUN), einen Fehler (BUG) oder Feedback (FED) ein, auch mit Dateien, sieht seine Tickets mit Stand und
 * öffentlichem Verlauf und kann nachfragen. Nur Superuser sehen alle Tickets (Board unter Entwicklerportal › 09 Tickets).
 *
 * Speichern ist gebündelt: Stand, Art, Priorität, Zuständigkeit, PRs, Kommentar und Dateien gehen in einem Aufruf,
 * und die einreichende Person bekommt höchstens EINE Systemnachricht (nur, wenn sich für sie Sichtbares ändert).
 * Ein Job setzt Tickets mit „automatisch umsetzen“ auf „Umgesetzt“, sobald alle verknüpften PRs live sind.
 */
import { and, count, desc, eq, gte, inArray, isNull, lt, schema as s, type SQL, sql } from '@eudef/db'
import {
  cleanFileName, DEPLOY_TICKET_MODES, isWishClosed, shipState, WISH_FILES, WISH_KIND_LABEL, WISH_KINDS, WISH_PRIORITIES, WISH_PRIORITY_LABEL,
  WISH_STATUS_LABEL, WISH_STATUSES, wishClientSummary, wishKey, wishNotification, type WishKind, type WishPullState, type WishStatus,
} from '@eudef/domain'
import { z } from 'zod'
import { sniffImage } from './briefing-attachments.ts'
import { deleteUploads, storeUpload } from './uploads.ts'
import { type GithubConfig, loadOpenPulls, loadPullList } from './github.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import { commentLinkedPulls, type WishPrLink } from './wish-pr-comment.ts'
import type { Db } from './people.ts'

export { WISH_KIND_LABEL, WISH_KINDS, WISH_STATUS_LABEL, WISH_STATUSES }
export type { WishKind, WishStatus }

/** Höchstens so viele Einreichungen je Person in 24 Stunden (gegen versehentliches Mehrfach-Absenden und Spam) */
export const WISH_DAILY_LIMIT = 20
/** Höchstens so viele Nachfragen je Person in 24 Stunden */
export const WISH_REPLY_LIMIT = 30
/** Höchstens so viele hochgeladene, noch nicht abgeschickte Dateien je Person */
const STAGED_LIMIT = 20

/** Pfad im Einsatz- oder Entwicklerportal, von dem aus eingereicht wurde; alles andere wird verworfen */
const Page = z.string().trim().max(255).transform(v => (/^\/(?:portal|entwickler)([/?#][\w\-/.?=&%#]*)?$/.test(v) ? v : ''))
const FileIds = z.array(z.number().int().positive()).max(WISH_FILES.maxPerTicket).default([])

const Size = z.object({ w: z.number().int().min(0).max(20000), h: z.number().int().min(0).max(20000) })
/** Browser und Bildschirm beim Einreichen; gespeichert nur bei Fehlern (BUG) */
export const ClientInput = z.object({
  ua: z.string().max(1000).transform(v => v.slice(0, 400)),
  viewport: Size,
  screen: Size,
  dpr: z.number().min(0.1).max(10),
  touch: z.boolean(),
  lang: z.string().max(35).default(''),
  dark: z.boolean().nullable().default(null),
})

const Title = z.string().trim().min(3, 'Bitte einen kurzen Titel angeben (mind. 3 Zeichen).').max(160)
const Body = z.string().trim().min(1, 'Bitte beschreiben, worum es geht.').max(5000)
const MessageFiles = FileIds.pipe(z.array(z.number()).max(WISH_FILES.maxPerMessage, `Höchstens ${WISH_FILES.maxPerMessage} Dateien.`))

export const SubmitInput = z.object({
  kind: z.enum(WISH_KINDS),
  title: Title,
  body: Body,
  page: Page.default(''),
  fileIds: MessageFiles,
  /** fehlt oder ist kaputt: Ticket geht trotzdem durch, nur ohne Umgebung */
  client: ClientInput.nullable().catch(null).default(null),
})
export type SubmitInput = z.input<typeof SubmitInput>

/** Zuständige: nur Superuser, höchstens 10 */
const Assignees = z.array(z.number().int().positive()).max(10, 'Höchstens 10 Zuständige.').transform(a => [...new Set(a)])

/** Ticket direkt im Board anlegen (Superuser): mit Priorität, Stand und Zuständigkeit */
export const CreateInput = z.object({
  kind: z.enum(WISH_KINDS),
  title: Title,
  body: Body,
  status: z.enum(['new', 'planned', 'progress']).default('new'),
  priority: z.enum(WISH_PRIORITIES).default('mid'),
  assigneeIds: Assignees.default([]),
  fileIds: MessageFiles,
})
export type CreateInput = z.input<typeof CreateInput>

export const ReplyInput = z.object({
  body: z.string().trim().max(5000).default(''),
  fileIds: FileIds.pipe(z.array(z.number()).max(WISH_FILES.maxPerMessage, `Höchstens ${WISH_FILES.maxPerMessage} Dateien.`)),
})
export type ReplyInput = z.infer<typeof ReplyInput>

export const UpdateInput = z.object({
  kind: z.enum(WISH_KINDS).optional(),
  status: z.enum(WISH_STATUSES).optional(),
  priority: z.enum(WISH_PRIORITIES).optional(),
  /** komplette neue Liste der Zuständigen */
  assigneeIds: Assignees.optional(),
  pulls: z.array(z.number().int().positive().max(999999)).max(20).optional(),
  autoDone: z.boolean().optional(),
  comment: z.string().trim().max(5000).optional(),
  internal: z.boolean().default(false),
  files: z.array(z.object({ id: z.number().int().positive(), internal: z.boolean().default(false) })).max(WISH_FILES.maxPerTicket).default([]),
  /** false = still speichern (z. B. beim Verschieben ohne Haken „benachrichtigen“) */
  notify: z.boolean().default(true),
})
export type UpdateInput = z.infer<typeof UpdateInput>

export const UploadInput = z.object({
  name: z.string().max(400),
  base64: z.string().min(1).max(Math.ceil(WISH_FILES.maxBytes * 4 / 3) + 16),
})
export type UploadInput = z.infer<typeof UploadInput>

/* ---------- Hilfen ---------- */

async function namesOf(db: Db, ids: (number | null | undefined)[]) {
  const uniq = [...new Set(ids.filter((x): x is number => x != null))]
  const rows = uniq.length ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, uniq)) : []
  return new Map(rows.map(r => [r.id, r.callsign]))
}

/**
 * Freigewordene Nummern (gelöscht oder umgestuft) je Art: höchste vergebene. Damit wird z. B. WUN-12 nach dem Löschen
 * nicht neu vergeben, und alte Links aus Benachrichtigungen zeigen nie auf ein fremdes Ticket.
 */
const SETTING_SEQ_FLOOR = 'wishSeqFloor'

async function seqFloor(db: Db): Promise<Partial<Record<WishKind, number>>> {
  const [r] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, SETTING_SEQ_FLOOR))
  return r?.value && typeof r.value === 'object' ? r.value as Partial<Record<WishKind, number>> : {}
}

async function retireSeq(db: Db, kind: WishKind, seq: number) {
  const floor = await seqFloor(db)
  if ((floor[kind] ?? 0) >= seq) return
  const value = { ...floor, [kind]: seq }
  await db.insert(s.setting).values({ key: SETTING_SEQ_FLOOR, value }).onDuplicateKeyUpdate({ set: { value } })
}

async function nextSeq(db: Db, kind: WishKind) {
  const [r] = await db.select({ n: sql<number>`COALESCE(MAX(${s.portalWish.seq}), 0)` }).from(s.portalWish).where(eq(s.portalWish.kind, kind))
  return Math.max(Number(r?.n ?? 0), (await seqFloor(db))[kind] ?? 0) + 1
}

const isDupKey = (e: unknown) => /Duplicate entry|ER_DUP_ENTRY/i.test(String((e as { message?: string, cause?: { message?: string } })?.cause?.message ?? (e as Error)?.message ?? ''))

/** Hochgeladene, noch nicht abgeschickte Dateien dieser Person an ein Ticket hängen */
async function attachStaged(db: Db, uploaderId: number, wishId: number, files: readonly { id: number, internal: boolean }[]) {
  if (!files.length) return 0
  const ids = files.map(f => f.id)
  const rows = await db.select({ id: s.portalWishFile.id }).from(s.portalWishFile)
    .where(and(inArray(s.portalWishFile.id, ids), eq(s.portalWishFile.uploaderId, uploaderId), eq(s.portalWishFile.staged, true)))
  if (rows.length !== ids.length) throw new ServiceError('Eine Datei ist nicht mehr da. Bitte erneut hochladen.', 400)
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.portalWishFile).where(and(eq(s.portalWishFile.wishId, wishId), eq(s.portalWishFile.staged, false)))
  if (n + ids.length > WISH_FILES.maxPerTicket) throw new ServiceError(`Höchstens ${WISH_FILES.maxPerTicket} Dateien je Ticket.`, 400)
  for (const f of files) {
    await db.update(s.portalWishFile).set({ wishId, staged: false, internal: f.internal }).where(eq(s.portalWishFile.id, f.id))
  }
  return ids.length
}

/* ---------- Dateien ---------- */

/** Erkennt den Dateityp am Inhalt: Bilder, PDF oder reiner Text (UTF-8 ohne Nullbytes) */
export function sniffWishFile(buf: Buffer): string | null {
  const img = sniffImage(buf)
  if (img) return img
  if (buf.length >= 6 && buf.toString('ascii', 0, 6).match(/^GIF8[79]a$/)) return 'image/gif'
  if (buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf'
  if (buf.includes(0)) return null
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf)
    return 'text/plain'
  }
  catch {
    return null
  }
}

/** Datei vorab hochladen (gehört noch zu keinem Ticket); Absenden, Nachfragen oder Speichern hängt sie an */
export async function uploadWishFile(db: Db, actor: Actor, input: UploadInput, now = new Date()) {
  const buf = Buffer.from(input.base64, 'base64')
  if (!buf.length) throw new ServiceError('Die Datei ist leer.', 400)
  if (buf.length > WISH_FILES.maxBytes) throw new ServiceError(`Die Datei ist zu groß (höchstens ${WISH_FILES.maxBytes / 1024 / 1024} MB).`, 400)
  const mime = sniffWishFile(buf)
  if (!mime) throw new ServiceError('Erlaubt sind Bilder (PNG, JPG, WebP, GIF), PDF und Textdateien (TXT, LOG).', 400)
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.portalWishFile).where(and(eq(s.portalWishFile.uploaderId, actor.id), eq(s.portalWishFile.staged, true)))
  if (n >= STAGED_LIMIT) throw new ServiceError('Zu viele Dateien warten aufs Absenden. Bitte erst absenden oder später erneut versuchen.', 429)
  let name = cleanFileName(input.name)
  if (mime === 'text/plain' && !/\.(txt|log)$/i.test(name)) name = `${name.slice(0, 155)}.txt`
  const uploadId = await storeUpload(db, { kind: 'wish', mime, data: buf, uploadedById: actor.id, createdAt: now })
  const [r] = await db.insert(s.portalWishFile).values({ uploaderId: actor.id, name, uploadId, staged: true, createdAt: now })
  return { id: r.insertId, name, mime, bytes: buf.length }
}

/** Datei laden: Superuser alles, sonst eigene vorab hochgeladene oder öffentliche Dateien eigener Tickets */
export async function loadWishFile(db: Db, viewer: { id: number, isSuperuser: boolean }, fileId: number) {
  const [f] = await db.select({
    name: s.portalWishFile.name, mime: s.upload.mime, data: s.upload.data, internal: s.portalWishFile.internal,
    staged: s.portalWishFile.staged, uploaderId: s.portalWishFile.uploaderId, owner: s.portalWish.memberId,
  }).from(s.portalWishFile).innerJoin(s.upload, eq(s.upload.id, s.portalWishFile.uploadId))
    .leftJoin(s.portalWish, eq(s.portalWish.id, s.portalWishFile.wishId)).where(eq(s.portalWishFile.id, fileId))
  if (!f) return null
  const may = viewer.isSuperuser
    || (f.staged && f.uploaderId === viewer.id)
    || (!f.staged && !f.internal && f.owner === viewer.id)
  return may ? f : null
}

/** Vorab hochgeladene Datei wieder entfernen (nur eigene, nicht abgeschickte) */
export async function discardStagedFile(db: Db, actor: Actor, fileId: number) {
  await removeWishFiles(db, and(eq(s.portalWishFile.id, fileId), eq(s.portalWishFile.uploaderId, actor.id), eq(s.portalWishFile.staged, true)))
  return { ok: true }
}

/** Nicht abgeschickte Dateien nach einem Tag löschen (Job) */
export async function purgeStagedWishFiles(db: Db, now = new Date()) {
  const before = new Date(now.getTime() - WISH_FILES.stagedHours * 3600_000)
  return removeWishFiles(db, and(eq(s.portalWishFile.staged, true), lt(s.portalWishFile.createdAt, before)))
}

/** Dateien samt Inhalt löschen (die Daten in `upload` hängen nicht per Cascade an der Datei) */
async function removeWishFiles(db: Db, where: SQL | undefined) {
  const rows = await db.select({ uploadId: s.portalWishFile.uploadId }).from(s.portalWishFile).where(where)
  if (!rows.length) return 0
  const [r] = await db.delete(s.portalWishFile).where(where)
  await deleteUploads(db, rows.map(x => x.uploadId))
  return r.affectedRows
}

/** Datei aus einem Ticket löschen (Superuser) */
export async function deleteWishFile(db: Db, actor: Actor, wishId: number, fileId: number, now = new Date()) {
  const [f] = await db.select({ name: s.portalWishFile.name, internal: s.portalWishFile.internal }).from(s.portalWishFile)
    .where(and(eq(s.portalWishFile.id, fileId), eq(s.portalWishFile.wishId, wishId)))
  if (!f) throw new ServiceError('Datei nicht gefunden.', 404)
  await removeWishFiles(db, eq(s.portalWishFile.id, fileId))
  await db.insert(s.portalWishEntry).values({ wishId, authorId: actor.id, type: 'event', internal: f.internal, body: `Datei „${f.name}“ entfernt`, createdAt: now })
  return { ok: true }
}

/* ---------- Pull Requests ---------- */

export interface PullBrief {
  number: number
  title: string
  url: string
  state: WishPullState
}

/** Stand der PRs aus dem GitHub-Zwischenspeicher (offen/gemergt/live); scheitert GitHub, ist er „unbekannt“ */
export async function pullBriefs(cfg: GithubConfig | null, numbers: readonly number[], now = Date.now()): Promise<Map<number, PullBrief>> {
  const out = new Map<number, PullBrief>()
  const url = (n: number) => (cfg?.repo ? `https://github.com/${cfg.repo}/pull/${n}` : '')
  for (const n of numbers) out.set(n, { number: n, title: '', url: url(n), state: 'unknown' })
  if (!cfg?.repo || !numbers.length) return out
  try {
    const [merged, open] = await Promise.all([loadPullList(cfg, now), loadOpenPulls(cfg, now)])
    const deploys = Boolean(cfg.liveBranch && cfg.liveBranch !== cfg.branch)
    for (const e of merged.entries) {
      if (!out.has(e.number)) continue
      // Ohne ausgerollten Zweig ist gemergt gleich live; ist der Abgleich unbekannt, lieber „gemergt“
      out.set(e.number, { number: e.number, title: e.title, url: e.url, state: !deploys || e.live === true ? 'live' : 'merged' })
    }
    for (const p of open.pulls) {
      if (!out.has(p.number)) continue
      out.set(p.number, { number: p.number, title: p.title, url: p.url, state: p.draft ? 'draft' : 'open' })
    }
  }
  catch (e) {
    console.warn(`[wishes] GitHub: ${(e as Error).message}`)
  }
  return out
}

/** PR-Suche für „PR verknüpfen“: offene zuerst, dann gemergte; Nummer oder Wörter im Titel */
export async function searchPulls(cfg: GithubConfig, q: string, now = Date.now()) {
  if (!cfg.repo) throw new ServiceError('Kein GitHub-Repo eingestellt.', 400)
  const query = q.trim().toLowerCase().replace(/^#/, '')
  const [merged, open] = await Promise.all([loadPullList(cfg, now), loadOpenPulls(cfg, now)])
  const deploys = Boolean(cfg.liveBranch && cfg.liveBranch !== cfg.branch)
  const all: PullBrief[] = [
    ...open.pulls.map(p => ({ number: p.number, title: p.title, url: p.url, state: (p.draft ? 'draft' : 'open') as WishPullState })),
    ...merged.entries.map(e => ({ number: e.number, title: e.title, url: e.url, state: (!deploys || e.live === true ? 'live' : 'merged') as WishPullState })),
  ]
  const words = query.split(/\s+/).filter(Boolean)
  const hits = !words.length
    ? all
    : all.filter(p => (/^\d+$/.test(query) && String(p.number).startsWith(query)) || words.every(w => p.title.toLowerCase().includes(w)))
  return hits.slice(0, 10)
}

/* ---------- Einreichen und eigene Tickets ---------- */

/** `opts.flag`: Rückmeldung zur Beta eines Feature-Schalters (07 Feature-Schalter, nur über lib/feature-flags.ts) */
export async function submitWish(db: Db, actor: Actor, input: SubmitInput, now = new Date(), opts: { flag?: string } = {}) {
  const since = new Date(now.getTime() - 24 * 3600 * 1000)
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.portalWish)
    .where(and(eq(s.portalWish.memberId, actor.id), gte(s.portalWish.createdAt, since)))
  if (n >= WISH_DAILY_LIMIT) throw new ServiceError(`Du hast heute schon ${WISH_DAILY_LIMIT} Einträge eingereicht. Bitte morgen wieder.`, 429)
  const i = SubmitInput.parse(input)
  return insertWish(db, actor, {
    kind: i.kind, title: i.title, body: i.body, page: i.page || null, flag: opts.flag ?? null,
    client: i.kind === 'bug' ? i.client : null, createdAt: now,
  }, i.fileIds)
}

/**
 * Ticket direkt im Board anlegen (Superuser). Die anlegende Person gilt als Einreichende (sieht es auch unter
 * Feedback & Wünsche); keine Benachrichtigung, keine Tagesgrenze. Zuständig kann nur ein Superuser sein.
 */
export async function createTicket(db: Db, actor: Actor, input: CreateInput, now = new Date()) {
  const i = CreateInput.parse(input)
  const names = await superuserNames(db, i.assigneeIds)
  const statusChanged = i.status !== 'new'
  const created = await insertWish(db, actor, {
    kind: i.kind, title: i.title, body: i.body, status: i.status, priority: i.priority,
    statusChangedAt: statusChanged ? now : null, statusChangedById: statusChanged ? actor.id : null, createdAt: now,
  }, i.fileIds)
  if (i.assigneeIds.length) await db.insert(s.portalWishAssignee).values(i.assigneeIds.map(memberId => ({ wishId: created.id, memberId, createdAt: now })))
  const who = i.assigneeIds.map(id => names.get(id)!).join(', ')
  await db.insert(s.portalWishEntry).values({ wishId: created.id, authorId: actor.id, type: 'event', internal: true, body: `Im Ticket-Board angelegt${who ? ` · Zuständig: ${who}` : ''}`, createdAt: now })
  await notifyAssigned(db, actor, i.assigneeIds, created.key, i.title, now)
  return created
}

/** Namen der Zuständigen; wirft, wenn jemand kein Superuser (mehr) ist */
async function superuserNames(db: Db, ids: readonly number[]): Promise<Map<number, string>> {
  if (!ids.length) return new Map()
  const rows = await db.select({ id: s.member.id, ok: s.member.isSuperuser, name: s.member.callsign }).from(s.member).where(inArray(s.member.id, [...ids]))
  if (rows.length !== ids.length || rows.some(r => !r.ok)) throw new ServiceError('Zuständig können nur Superuser sein.', 400)
  return new Map(rows.map(r => [r.id, r.name]))
}

/** Glocke an neu Zugewiesene (nicht an sich selbst) */
async function notifyAssigned(db: Db, actor: Actor, ids: readonly number[], key: string, title: string, now: Date) {
  const others = ids.filter(id => id !== actor.id)
  if (!others.length) return
  await notifyMembers(db, others, {
    title: `${key} „${title}“: ${actor.callsign} hat dich zugewiesen`.slice(0, 160),
    body: 'Du bist jetzt für dieses Ticket zuständig.',
    link: `/entwickler/tickets?t=${key}`,
  }, now)
}

/** Ticket aus dem Fehlerprotokoll: optional sich selbst zuweisen */
export async function assignWish(db: Db, wishId: number, memberIds: readonly number[], now = new Date()) {
  if (memberIds.length) await db.insert(s.portalWishAssignee).values(memberIds.map(memberId => ({ wishId, memberId, createdAt: now })))
}

type WishValues = Omit<typeof s.portalWish.$inferInsert, 'id' | 'memberId' | 'seq'>

async function insertWish(db: Db, actor: Actor, values: WishValues, fileIds: readonly number[]) {
  // Zwei gleichzeitige Einreichungen derselben Art können dieselbe Nummer ziehen: dann neu versuchen
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.transaction(async (tx) => {
        const seq = await nextSeq(tx, values.kind)
        const [res] = await tx.insert(s.portalWish).values({ ...values, memberId: actor.id, seq })
        await attachStaged(tx, actor.id, res.insertId, fileIds.map(id => ({ id, internal: false })))
        return { id: res.insertId, key: wishKey(values.kind, seq) }
      })
    }
    catch (e) {
      if (attempt < 3 && isDupKey(e)) continue
      throw e
    }
  }
}

/** Eigene Tickets, neueste zuerst: öffentlicher Verlauf und Dateien, ohne Interna; Umsetzung ohne PR-Nummern */
export async function myWishes(db: Db, memberId: number, cfg: GithubConfig | null = null) {
  const rows = await db.select().from(s.portalWish).where(eq(s.portalWish.memberId, memberId)).orderBy(desc(s.portalWish.createdAt), desc(s.portalWish.id))
  const ids = rows.map(r => r.id)
  const [entries, files, pulls] = ids.length
    ? await Promise.all([
        db.select().from(s.portalWishEntry).where(and(inArray(s.portalWishEntry.wishId, ids), eq(s.portalWishEntry.internal, false))).orderBy(s.portalWishEntry.createdAt, s.portalWishEntry.id),
        db.select({ id: s.portalWishFile.id, wishId: s.portalWishFile.wishId, name: s.portalWishFile.name, mime: s.upload.mime, bytes: s.upload.bytes, uploaderId: s.portalWishFile.uploaderId })
          .from(s.portalWishFile).innerJoin(s.upload, eq(s.upload.id, s.portalWishFile.uploadId)).where(and(inArray(s.portalWishFile.wishId, ids), eq(s.portalWishFile.internal, false), eq(s.portalWishFile.staged, false))).orderBy(s.portalWishFile.id),
        db.select().from(s.portalWishPull).where(inArray(s.portalWishPull.wishId, ids)),
      ])
    : [[], [], []]
  const names = await namesOf(db, entries.map(e => e.authorId))
  const briefs = await pullBriefs(cfg, [...new Set(pulls.map(p => p.number))])
  return rows.map(r => ({
    id: r.id,
    key: wishKey(r.kind, r.seq),
    formerKey: r.formerKey,
    kind: r.kind,
    title: r.title,
    body: r.body,
    page: r.page,
    status: r.status,
    createdAt: r.createdAt,
    statusChangedAt: r.statusChangedAt,
    canReply: !isWishClosed(r.status),
    ship: shipState(pulls.filter(p => p.wishId === r.id).map(p => briefs.get(p.number)?.state ?? 'unknown')),
    entries: entries.filter(e => e.wishId === r.id).map(e => ({
      id: e.id, type: e.type, body: e.body, createdAt: e.createdAt,
      by: e.authorId === memberId ? 'Du' : e.authorId ? (names.get(e.authorId) ?? 'Gelöschtes Mitglied') : (e.type === 'event' ? 'System' : 'Gelöschtes Mitglied'),
      mine: e.authorId === memberId,
    })),
    files: files.filter(f => f.wishId === r.id).map(f => ({ id: f.id, name: f.name, mime: f.mime, bytes: f.bytes, mine: f.uploaderId === memberId })),
  }))
}

/** Nächste Nummer je Art (Vorschau beim Einreichen; bei gleichzeitigen Einreichungen kann es eine höher werden) */
export async function nextWishKeys(db: Db) {
  const rows = await db.select({ kind: s.portalWish.kind, n: sql<number>`MAX(${s.portalWish.seq})` }).from(s.portalWish).groupBy(s.portalWish.kind)
  const floor = await seqFloor(db)
  const out = {} as Record<WishKind, string>
  for (const k of WISH_KINDS) out[k] = wishKey(k, Math.max(Number(rows.find(r => r.kind === k)?.n ?? 0), floor[k] ?? 0) + 1)
  return out
}

/** Nachfrage der einreichenden Person: Text und/oder Dateien; meldet sich bei der zuständigen Person */
export async function replyToWish(db: Db, actor: Actor, wishId: number, input: ReplyInput, now = new Date()) {
  const [w] = await db.select().from(s.portalWish).where(eq(s.portalWish.id, wishId))
  if (!w || w.memberId !== actor.id) throw new ServiceError('Ticket nicht gefunden.', 404)
  if (isWishClosed(w.status)) throw new ServiceError('Das Ticket ist abgeschlossen. Bitte ein neues einreichen.', 400)
  if (!input.body && !input.fileIds.length) throw new ServiceError('Bitte etwas schreiben oder eine Datei anhängen.', 400)
  const since = new Date(now.getTime() - 24 * 3600 * 1000)
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.portalWishEntry)
    .where(and(eq(s.portalWishEntry.authorId, actor.id), eq(s.portalWishEntry.type, 'comment'), gte(s.portalWishEntry.createdAt, since)))
  if (n >= WISH_REPLY_LIMIT) throw new ServiceError('Heute schon viele Nachrichten. Bitte morgen wieder.', 429)
  const key = wishKey(w.kind, w.seq)
  await db.transaction(async (tx) => {
    const files = await attachStaged(tx, actor.id, wishId, input.fileIds.map(id => ({ id, internal: false })))
    const text = [input.body, files ? `+ ${files} ${files === 1 ? 'Datei' : 'Dateien'}` : ''].filter(Boolean).join('\n\n')
    await tx.insert(s.portalWishEntry).values({ wishId, authorId: actor.id, type: 'comment', body: text, createdAt: now })
    await tx.update(s.portalWish).set({ memberReplied: true }).where(eq(s.portalWish.id, wishId))
  })
  const assignees = (await db.select({ id: s.portalWishAssignee.memberId }).from(s.portalWishAssignee).where(eq(s.portalWishAssignee.wishId, wishId)))
    .map(r => r.id).filter(id => id !== actor.id)
  if (assignees.length) {
    await notifyMembers(db, assignees, {
      title: `${key} „${w.title}“: Nachfrage von ${actor.callsign}`.slice(0, 160),
      body: input.body || 'Neue Datei im Ticket.',
      link: `/entwickler/tickets?t=${key}`,
    }, now)
  }
  return { ok: true }
}

/* ---------- Board (Superuser) ---------- */

/** Alle Tickets fürs Board mit Verlauf, Dateien, PR-Stand, Namen und der Liste der Superuser (Zuständig) */
export async function allWishes(db: Db, cfg: GithubConfig | null = null) {
  const rows = await db.select().from(s.portalWish).orderBy(desc(s.portalWish.createdAt), desc(s.portalWish.id))
  const ids = rows.map(r => r.id)
  const [entries, files, pulls, supers, assigned] = await Promise.all([
    ids.length ? db.select().from(s.portalWishEntry).where(inArray(s.portalWishEntry.wishId, ids)).orderBy(s.portalWishEntry.createdAt, s.portalWishEntry.id) : [],
    ids.length
      ? db.select({ id: s.portalWishFile.id, wishId: s.portalWishFile.wishId, name: s.portalWishFile.name, mime: s.upload.mime, bytes: s.upload.bytes, internal: s.portalWishFile.internal, uploaderId: s.portalWishFile.uploaderId, createdAt: s.portalWishFile.createdAt })
          .from(s.portalWishFile).innerJoin(s.upload, eq(s.upload.id, s.portalWishFile.uploadId)).where(and(inArray(s.portalWishFile.wishId, ids), eq(s.portalWishFile.staged, false))).orderBy(s.portalWishFile.id)
      : [],
    ids.length ? db.select().from(s.portalWishPull).where(inArray(s.portalWishPull.wishId, ids)) : [],
    db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
      .where(and(eq(s.member.isSuperuser, true), eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).orderBy(s.member.callsign),
    ids.length ? db.select().from(s.portalWishAssignee).where(inArray(s.portalWishAssignee.wishId, ids)).orderBy(s.portalWishAssignee.createdAt) : [],
  ])
  const names = await namesOf(db, [...rows.flatMap(r => [r.memberId, r.statusChangedById]), ...assigned.map(a => a.memberId), ...entries.map(e => e.authorId), ...files.map(f => f.uploaderId)])
  const briefs = await pullBriefs(cfg, [...new Set(pulls.map(p => p.number))])
  const counts: Record<WishStatus, number> = { new: 0, planned: 0, progress: 0, done: 0, declined: 0 }
  for (const r of rows) counts[r.status] += 1
  const nameOf = (id: number | null) => (id ? (names.get(id) ?? null) : null)
  return {
    counts,
    superusers: supers.map(x => ({ id: x.id, name: x.callsign })),
    wishes: rows.map(r => ({
      id: r.id,
      key: wishKey(r.kind, r.seq),
      formerKey: r.formerKey,
      kind: r.kind,
      title: r.title,
      body: r.body,
      page: r.page,
      client: r.client ? { ...r.client, summary: wishClientSummary(r.client) } : null,
      status: r.status,
      priority: r.priority,
      assignees: assigned.filter(a => a.wishId === r.id).map(a => ({ id: a.memberId, name: nameOf(a.memberId) ?? '?' })),
      autoDone: r.autoDone,
      memberReplied: r.memberReplied,
      createdAt: r.createdAt,
      by: nameOf(r.memberId),
      statusChangedAt: r.statusChangedAt,
      statusChangedBy: nameOf(r.statusChangedById),
      pulls: pulls.filter(p => p.wishId === r.id).map(p => briefs.get(p.number)!).sort((a, b) => a.number - b.number),
      entries: entries.filter(e => e.wishId === r.id).map(e => ({
        id: e.id, type: e.type, internal: e.internal, body: e.body, createdAt: e.createdAt,
        by: e.authorId ? (nameOf(e.authorId) ?? 'Gelöschtes Mitglied') : (e.type === 'event' ? 'System' : 'Gelöschtes Mitglied'),
        fromMember: e.authorId != null && e.authorId === r.memberId,
      })),
      files: files.filter(f => f.wishId === r.id).map(f => ({ id: f.id, name: f.name, mime: f.mime, bytes: f.bytes, internal: f.internal, by: nameOf(f.uploaderId), createdAt: f.createdAt })),
    })),
  }
}

/** Anzahl neuer Tickets (Zähler im Menü für Superuser) */
export async function newWishCount(db: Db) {
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.portalWish).where(eq(s.portalWish.status, 'new'))
  return n
}

/**
 * Ticket speichern (Superuser): alles in einem Schritt. Verlauf bekommt ein öffentliches Ereignis (Stand, Art,
 * öffentliche Dateien) und ein internes (Priorität, Zuständigkeit, PRs, interne Dateien), dazu ggf. den Kommentar.
 * Die einreichende Person bekommt höchstens eine Systemnachricht.
 */
export async function updateWish(db: Db, actor: Actor, id: number, input: UpdateInput, now = new Date(), link?: WishPrLink | null) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await updateOnce(db, actor, id, input, now, link)
    }
    catch (e) {
      if (attempt < 3 && isDupKey(e)) continue
      throw e
    }
  }
}

async function updateOnce(db: Db, actor: Actor, id: number, input: UpdateInput, now: Date, link?: WishPrLink | null) {
  const result = await db.transaction(async (tx) => {
    const [w] = await tx.select().from(s.portalWish).where(eq(s.portalWish.id, id))
    if (!w) throw new ServiceError('Ticket nicht gefunden.', 404)
    const set: Partial<typeof s.portalWish.$inferInsert> = { memberReplied: false }
    const pub: string[] = []
    const intern: string[] = []
    let key = wishKey(w.kind, w.seq)

    if (input.kind && input.kind !== w.kind) {
      const seq = await nextSeq(tx, input.kind)
      const old = key
      key = wishKey(input.kind, seq)
      Object.assign(set, { kind: input.kind, seq, formerKey: old })
      await retireSeq(tx, w.kind, w.seq)
      pub.push(`Art ${WISH_KIND_LABEL[w.kind]} → ${WISH_KIND_LABEL[input.kind]} (${old} → ${key})`)
    }
    const statusChanged = input.status !== undefined && input.status !== w.status
    if (statusChanged) {
      Object.assign(set, { status: input.status, statusChangedAt: now, statusChangedById: actor.id })
      pub.push(`Stand ${WISH_STATUS_LABEL[w.status]} → ${WISH_STATUS_LABEL[input.status!]}`)
    }
    if (input.priority && input.priority !== w.priority) {
      set.priority = input.priority
      intern.push(`Priorität ${WISH_PRIORITY_LABEL[input.priority]}`)
    }
    let assignedNow: number[] = []
    let addedPulls: number[] = []
    if (input.assigneeIds) {
      const before = (await tx.select({ id: s.portalWishAssignee.memberId }).from(s.portalWishAssignee).where(eq(s.portalWishAssignee.wishId, id))).map(r => r.id)
      const next = input.assigneeIds
      assignedNow = next.filter(m => !before.includes(m))
      const removed = before.filter(m => !next.includes(m))
      const names = await namesOf(tx, [...assignedNow, ...removed])
      // Neu Zugewiesene müssen Superuser sein; wer es nicht mehr ist, lässt sich trotzdem austragen
      await superuserNames(tx, assignedNow)
      if (removed.length) await tx.delete(s.portalWishAssignee).where(and(eq(s.portalWishAssignee.wishId, id), inArray(s.portalWishAssignee.memberId, removed)))
      if (assignedNow.length) await tx.insert(s.portalWishAssignee).values(assignedNow.map(memberId => ({ wishId: id, memberId, createdAt: now })))
      if (assignedNow.length || removed.length) {
        const parts = [...assignedNow.map(m => `+ ${names.get(m) ?? '?'}`), ...removed.map(m => `− ${names.get(m) ?? '?'}`)]
        intern.push(`Zuständig: ${parts.join(', ')}${next.length ? '' : ' (jetzt niemand)'}`)
      }
    }
    if (input.pulls) {
      const before = (await tx.select({ n: s.portalWishPull.number }).from(s.portalWishPull).where(eq(s.portalWishPull.wishId, id))).map(r => r.n)
      const next = [...new Set(input.pulls)]
      const added = next.filter(n => !before.includes(n))
      const removed = before.filter(n => !next.includes(n))
      if (removed.length) await tx.delete(s.portalWishPull).where(and(eq(s.portalWishPull.wishId, id), inArray(s.portalWishPull.number, removed)))
      if (added.length) await tx.insert(s.portalWishPull).values(added.map(number => ({ wishId: id, number })))
      addedPulls = added
      for (const n of added) intern.push(`PR #${n} verknüpft`)
      for (const n of removed) intern.push(`PR #${n} gelöst`)
    }
    if (input.autoDone !== undefined && input.autoDone !== w.autoDone) {
      set.autoDone = input.autoDone
      intern.push(input.autoDone ? 'Automatisch umsetzen, sobald die PRs live sind' : 'Nicht automatisch umsetzen')
    }
    const pubFiles = input.files.filter(f => !f.internal).length
    const intFiles = input.files.length - pubFiles
    await attachStaged(tx, actor.id, id, input.files)
    if (pubFiles) pub.push(`${pubFiles} ${pubFiles === 1 ? 'Datei' : 'Dateien'} angehängt`)
    if (intFiles) intern.push(`${intFiles} ${intFiles === 1 ? 'interne Datei' : 'interne Dateien'} angehängt`)

    await tx.update(s.portalWish).set(set).where(eq(s.portalWish.id, id))
    const comment = input.comment ?? ''
    const rows: (typeof s.portalWishEntry.$inferInsert)[] = []
    if (pub.length) rows.push({ wishId: id, authorId: actor.id, type: 'event', internal: false, body: pub.join(' · '), createdAt: now })
    if (intern.length) rows.push({ wishId: id, authorId: actor.id, type: 'event', internal: true, body: intern.join(' · '), createdAt: now })
    if (comment) rows.push({ wishId: id, authorId: actor.id, type: 'comment', internal: input.internal, body: comment, createdAt: now })
    if (rows.length) await tx.insert(s.portalWishEntry).values(rows)

    const changed = rows.length > 0 || (w.memberReplied && !set.memberReplied)
    const msg = wishNotification({
      kind: (set.kind ?? w.kind) as WishKind, key, title: w.title, status: (set.status ?? w.status) as WishStatus,
      statusChanged, comment: input.internal ? '' : comment, publicFiles: pubFiles,
    })
    return { changed, key, kind: (set.kind ?? w.kind) as WishKind, memberId: w.memberId, msg, assignedNow, addedPulls, title: w.title }
  })
  await notifyAssigned(db, actor, result.assignedNow, result.key, result.title, now)
  // Neu verknüpfte PRs bekommen einen kurzen Kommentar mit der Ticketnummer (nur wenn ein Schreibzugang mitkommt)
  const prComments = link === undefined ? null : await commentLinkedPulls(link, result.key, result.kind, result.addedPulls)
  if (prComments?.failed.length) {
    await db.insert(s.portalWishEntry).values({
      wishId: id, authorId: actor.id, type: 'event', internal: true, createdAt: now,
      body: `Kommentar in ${prComments.failed.map(n => `PR #${n}`).join(', ')} nicht möglich (GitHub-Token mit Schreibrecht fehlt oder GitHub nicht erreichbar)`,
    })
  }

  // Die eigene Einreichung braucht keine Nachricht; „nicht benachrichtigen“ unterdrückt sie
  let notified = false
  if (result.msg && input.notify && result.memberId && result.memberId !== actor.id) {
    await notifyMembers(db, [result.memberId], { ...result.msg, link: `/portal/feedback#${result.key}` }, now)
    notified = true
  }
  return { changed: result.changed, notified, key: result.key, prComments }
}

export async function deleteWish(db: Db, id: number) {
  const [w] = await db.select({ kind: s.portalWish.kind, seq: s.portalWish.seq }).from(s.portalWish).where(eq(s.portalWish.id, id))
  if (!w) throw new ServiceError('Ticket nicht gefunden.', 404)
  await db.transaction(async (tx) => {
    await retireSeq(tx, w.kind, w.seq)
    await removeWishFiles(tx, eq(s.portalWishFile.wishId, id))
    await tx.delete(s.portalWish).where(eq(s.portalWish.id, id))
  })
  return { ok: true }
}

/* ---------- 02 Deploy: Tickets mit dem Deploy verbinden ---------- */

/** Offene Tickets für den Dialog „Deploy-PR anlegen“ (nur Superuser): Nummer, Titel, Stand, verknüpfte PRs */
export async function loadDeployTickets(db: Db) {
  const rows = await db.select({
    id: s.portalWish.id, kind: s.portalWish.kind, seq: s.portalWish.seq, title: s.portalWish.title,
    status: s.portalWish.status, priority: s.portalWish.priority, autoDone: s.portalWish.autoDone,
  }).from(s.portalWish).where(inArray(s.portalWish.status, ['new', 'planned', 'progress'])).orderBy(desc(s.portalWish.id)).limit(300)
  const pulls = rows.length ? await db.select().from(s.portalWishPull).where(inArray(s.portalWishPull.wishId, rows.map(r => r.id))) : []
  return rows.map(r => ({
    id: r.id,
    key: wishKey(r.kind, r.seq),
    kind: r.kind,
    title: r.title,
    status: r.status,
    priority: r.priority,
    autoDone: r.autoDone,
    pulls: pulls.filter(p => p.wishId === r.id).map(p => p.number).sort((x, y) => x - y),
  }))
}

export const DeployTicketInput = z.object({
  id: z.number().int().positive(),
  mode: z.enum(DEPLOY_TICKET_MODES),
  /** PRs dieses Deploys, die zum Ticket gehören (werden verknüpft) */
  pulls: z.array(z.number().int().positive()).max(20).default([]),
})
export type DeployTicketInput = z.infer<typeof DeployTicketInput>

/** Vorab prüfen (vor dem Anlegen des PRs): Ticket offen, PRs gehören zum Deploy, „Schließt“ braucht mindestens einen PR */
export async function checkDeployTickets(db: Db, tickets: readonly DeployTicketInput[], deployPulls: readonly number[]) {
  if (new Set(tickets.map(t => t.id)).size !== tickets.length) throw new ServiceError('Ein Ticket ist doppelt ausgewählt.', 400)
  if (!tickets.length) return [] as { id: number, key: string, mode: DeployTicketInput['mode'] }[]
  const rows = await db.select({ id: s.portalWish.id, kind: s.portalWish.kind, seq: s.portalWish.seq, status: s.portalWish.status })
    .from(s.portalWish).where(inArray(s.portalWish.id, tickets.map(t => t.id)))
  return tickets.map((t) => {
    const w = rows.find(r => r.id === t.id)
    if (!w) throw new ServiceError('Ein ausgewähltes Ticket gibt es nicht mehr.', 404)
    const key = wishKey(w.kind, w.seq)
    if (isWishClosed(w.status)) throw new ServiceError(`${key} ist schon geschlossen.`, 409)
    const foreign = t.pulls.filter(n => !deployPulls.includes(n))
    if (foreign.length) throw new ServiceError(`${key}: PR ${foreign.map(n => `#${n}`).join(', ')} gehört nicht zu diesem Deploy.`, 400)
    if (t.mode === 'close' && !t.pulls.length) throw new ServiceError(`${key}: Zum Schließen bitte mindestens einen PR dieses Deploys wählen.`, 400)
    return { id: t.id, key, mode: t.mode }
  })
}

/**
 * Nach dem Anlegen des Deploy-PRs: gewählte PRs mit dem Ticket verknüpfen (bisherige bleiben). „Schließt“ schaltet
 * „automatisch umsetzen“ an, der Job wishes:ship setzt das Ticket auf Umgesetzt, sobald die PRs live sind (eine
 * Nachricht an die Person, wie bisher). „Bearbeitet“ setzt Neu/Eingeplant auf In Arbeit (übliche Nachricht).
 */
export async function linkDeployTicket(db: Db, actor: Actor, t: DeployTicketInput, deployNumber: number, now = new Date(), link?: WishPrLink | null) {
  const [w] = await db.select({ status: s.portalWish.status }).from(s.portalWish).where(eq(s.portalWish.id, t.id))
  if (!w || isWishClosed(w.status)) return
  const before = (await db.select({ n: s.portalWishPull.number }).from(s.portalWishPull).where(eq(s.portalWishPull.wishId, t.id))).map(r => r.n)
  const input: UpdateInput = {
    pulls: [...new Set([...before, ...t.pulls])],
    comment: t.mode === 'close'
      ? `Deploy #${deployNumber}: schließt das Ticket, sobald ${t.pulls.map(n => `#${n}`).join(', ')} live ${t.pulls.length === 1 ? 'ist' : 'sind'}.`
      : `Deploy #${deployNumber}: enthält Arbeit an diesem Ticket.`,
    internal: true,
    files: [],
    notify: true,
  }
  if (t.mode === 'close') input.autoDone = true
  if (t.mode === 'work' && (w.status === 'new' || w.status === 'planned')) input.status = 'progress'
  await updateWish(db, actor, t.id, input, now, link)
}

/* ---------- Job: automatisch umsetzen ---------- */

/** Tickets mit „automatisch umsetzen“, deren verknüpfte PRs alle live sind, auf „Umgesetzt“ setzen (eine Nachricht) */
export async function runWishShipTick(db: Db, cfg: GithubConfig, now = new Date()) {
  const purged = await purgeStagedWishFiles(db, now)
  const waiting = await db.select({ id: s.portalWish.id }).from(s.portalWish)
    .where(and(eq(s.portalWish.autoDone, true), inArray(s.portalWish.status, ['new', 'planned', 'progress'])))
  if (!waiting.length || !cfg.repo) return { shipped: 0, purged }
  const pulls = await db.select().from(s.portalWishPull).where(inArray(s.portalWishPull.wishId, waiting.map(w => w.id)))
  if (!pulls.length) return { shipped: 0, purged }
  const briefs = await pullBriefs(cfg, [...new Set(pulls.map(p => p.number))], now.getTime())
  let shipped = 0
  for (const { id } of waiting) {
    const mine = pulls.filter(p => p.wishId === id).map(p => p.number)
    if (!mine.length || !mine.every(n => briefs.get(n)?.state === 'live')) continue
    const [w] = await db.select().from(s.portalWish).where(eq(s.portalWish.id, id))
    if (!w || !w.autoDone || isWishClosed(w.status)) continue
    const key = wishKey(w.kind, w.seq)
    const prs = mine.map(n => `#${n}`).join(', ')
    await db.update(s.portalWish).set({ status: 'done', statusChangedAt: now, statusChangedById: null }).where(eq(s.portalWish.id, id))
    await db.insert(s.portalWishEntry).values([
      { wishId: id, type: 'event', internal: false, body: `Ist live · Stand ${WISH_STATUS_LABEL[w.status]} → ${WISH_STATUS_LABEL.done}`, createdAt: now },
      { wishId: id, type: 'event', internal: true, body: `PR ${prs} live, automatisch umgesetzt`, createdAt: now },
    ])
    const msg = wishNotification({ kind: w.kind, key, title: w.title, status: 'done', statusChanged: true, comment: '', publicFiles: 0, shippedNote: 'Ist live mit dem letzten Update.' })
    if (msg && w.memberId) await notifyMembers(db, [w.memberId], { ...msg, link: `/portal/feedback#${key}` }, now)
    shipped++
  }
  return { shipped, purged }
}
