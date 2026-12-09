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
  applyPreset, checkMove, cleanChecklist, daysSince, replyTarget, waitDue, workflowFor, cleanFieldValue, cleanFileName, cleanLabel, DEPLOY_TICKET_MODES, epicKey, fieldsForKind, fmtFieldValue, isWishClosed,
  linkStore, linkView, missingRequired, openRequiredFor, presetsFor, shipState, stageOf, TICKET_LINK_LABEL, TICKET_LINK_TYPES, TICKET_REMINDER_DAYS,
  type TicketCheckItem, type TicketConfig, type TicketFieldValue, type TicketLinkView, WISH_FILES, WISH_KIND_LABEL, WISH_KINDS, WISH_PRIORITIES,
  WISH_PRIORITY_LABEL, WISH_STATUS_LABEL, WISH_STATUSES, wishClientSummary, wishKey, wishNotification, type WishKind, type WishPriority,
  type WishPullState, type WishStatus,
} from '@eudef/domain'
import { z } from 'zod'
import { sniffImage } from './briefing-attachments.ts'
import { deleteUploads, storeUpload } from './uploads.ts'
import { type GithubConfig, loadOpenPulls, loadPullList } from './github.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import { currentDeploySha, liveReleaseFor, loadEpics, loadReleases, loadTicketConfig, nextRelease } from './tickets.ts'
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
/** Werte eigener Felder (Kennung → Wert; null entfernt); geprüft gegen die Konfiguration */
const FieldValues = z.record(z.string().regex(/^[a-z0-9_-]{1,32}$/i), z.unknown()).refine(v => Object.keys(v).length <= 60, 'Zu viele Felder.')
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum als JJJJ-MM-TT.')
const Labels = z.array(z.string().max(40)).max(20).transform(a => [...new Set(a.map(cleanLabel).filter(Boolean))])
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
  /** Felder mit „Person füllt aus“ */
  fields: FieldValues.default({}),
  /** „Welcher Bereich?“ (nur wenn die Komponente für die Person ausfüllbar ist) */
  component: z.string().max(32).nullable().default(null),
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
  component: z.string().max(32).nullable().default(null),
  labels: Labels.default([]),
  epicId: z.number().int().positive().nullable().default(null),
  releaseId: z.number().int().positive().nullable().default(null),
  dueOn: Day.nullable().default(null),
  points: z.number().int().min(0).max(999).nullable().default(null),
  fields: FieldValues.default({}),
  /** beim Anlegen anwenden (dazu kommen Presets mit „beim Anlegen“) */
  presetIds: z.array(z.string().max(32)).max(5).default([]),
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
  /** Spalte (Stage aus der Konfiguration); setzt auch den Grundstand. Vorrang vor `status`. */
  stage: z.string().max(32).optional(),
  /** Übergang aus dem Workflow (Knopf in der Schublade); muss zum Wechsel passen */
  transition: z.string().max(32).optional(),
  title: Title.optional(),
  component: z.string().max(32).nullable().optional(),
  labels: Labels.optional(),
  /** nur die genannten Felder ändern (null entfernt den Wert) */
  fields: FieldValues.optional(),
  /** ganze Checkliste */
  checklist: z.array(z.unknown()).max(60).optional(),
  epicId: z.number().int().positive().nullable().optional(),
  releaseId: z.number().int().positive().nullable().optional(),
  dueOn: Day.nullable().optional(),
  points: z.number().int().min(0).max(999).nullable().optional(),
  /** komplette neue Liste der Beobachter (Superuser) */
  watcherIds: Assignees.optional(),
  /** komplette neue Liste der Verknüpfungen aus Sicht dieses Tickets */
  links: z.array(z.object({ view: z.enum([...TICKET_LINK_TYPES, 'blockedBy', 'duplicatedBy']), id: z.number().int().positive() })).max(30).optional(),
  /** Presets jetzt anwenden (Checkliste, Priorität, Labels, Fälligkeit) */
  presetIds: z.array(z.string().max(32)).max(5).optional(),
})
export type UpdateInput = z.input<typeof UpdateInput>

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

/** Superuser (aktive Personen): erlaubte Werte für Felder vom Typ Person, Zuständige, Beobachter */
async function superuserIds(db: Db): Promise<number[]> {
  const rows = await db.select({ id: s.member.id }).from(s.member)
    .where(and(eq(s.member.isSuperuser, true), eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
  return rows.map(r => r.id)
}

/**
 * Werte eigener Felder prüfen. `allowed`: welche Felder diese Eingabe setzen darf. Unbekannte Felder → Fehler.
 * Gibt nur die geprüften Werte zurück (null = entfernen).
 */
function checkFields(cfg: TicketConfig, kind: WishKind, input: Record<string, unknown>, supers: readonly number[], allowed: (id: string) => boolean) {
  const out: Record<string, TicketFieldValue | null> = {}
  const fields = fieldsForKind(cfg, kind)
  for (const [id, v] of Object.entries(input)) {
    const f = fields.find(x => x.id === id)
    if (!f || !allowed(id)) throw new ServiceError('Unbekanntes Feld.', 400)
    const r = cleanFieldValue(f, v, supers)
    if ('error' in r) throw new ServiceError(r.error, 400)
    out[id] = r.value
  }
  return out
}
const compact = (v: Record<string, TicketFieldValue | null>) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null)) as Record<string, TicketFieldValue>

/**
 * `opts.flag`: Rückmeldung zur Beta eines Feature-Schalters (07 Feature-Schalter, nur über lib/feature-flags.ts).
 * `opts.fromSystem`: aus dem Fehlerprotokoll angelegt, Pflichtfelder für die Person gelten dann nicht.
 */
export async function submitWish(db: Db, actor: Actor, input: SubmitInput, now = new Date(), opts: { flag?: string, fromSystem?: boolean } = {}) {
  const since = new Date(now.getTime() - 24 * 3600 * 1000)
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.portalWish)
    .where(and(eq(s.portalWish.memberId, actor.id), gte(s.portalWish.createdAt, since)))
  if (n >= WISH_DAILY_LIMIT) throw new ServiceError(`Du hast heute schon ${WISH_DAILY_LIMIT} Einträge eingereicht. Bitte morgen wieder.`, 429)
  const i = SubmitInput.parse(input)
  const cfg = await loadTicketConfig(db)
  // Nur Felder mit „Person füllt aus“; Pflichtfelder davon müssen gesetzt sein (Beta-Rückmeldungen ausgenommen)
  const editable = fieldsForKind(cfg, i.kind).filter(f => f.member === 'edit')
  const fields = compact(checkFields(cfg, i.kind, i.fields, [], id => editable.some(f => f.id === id)))
  const missing = opts.flag || opts.fromSystem ? [] : missingRequired(editable, fields)
  if (missing.length) throw new ServiceError(`Bitte noch ausfüllen: ${missing.map(f => f.name).join(', ')}.`, 400)
  const compOk = cfg.sys.component.on && cfg.sys.component.member === 'edit' && cfg.components.some(c => c.id === i.component)
  const component = compOk ? i.component : null
  const leads = component && cfg.rules.component_leads ? (cfg.components.find(c => c.id === component)?.leads ?? []) : []
  const created = await insertWish(db, actor, {
    kind: i.kind, title: i.title, body: i.body, page: i.page || null, flag: opts.flag ?? null,
    client: i.kind === 'bug' ? i.client : null, createdAt: now, component, fields: Object.keys(fields).length ? fields : null,
  }, i.fileIds)
  if (leads.length) {
    await assignWish(db, created.id, leads, now)
    await db.insert(s.portalWishEntry).values({ wishId: created.id, type: 'event', internal: true, body: `Zuständig: Standard der Komponente ${cfg.components.find(c => c.id === component)!.name}`, createdAt: now })
    await notifyAssigned(db, actor, leads, created.key, i.title, now)
  }
  await applyAutoPresets(db, cfg, created.id, 'create', now)
  return created
}

/**
 * Ticket direkt im Board anlegen (Superuser). Die anlegende Person gilt als Einreichende (sieht es auch unter
 * Feedback & Wünsche) und beobachtet es; keine Benachrichtigung, keine Tagesgrenze. Zuständig kann nur ein Superuser sein.
 */
export async function createTicket(db: Db, actor: Actor, input: CreateInput, now = new Date()) {
  const i = CreateInput.parse(input)
  const cfg = await loadTicketConfig(db)
  const supers = await superuserIds(db)
  const fields = compact(checkFields(cfg, i.kind, i.fields, supers, () => true))
  const component = i.component && cfg.components.some(c => c.id === i.component) ? i.component : null
  let assignees = i.assigneeIds
  let leadNote = ''
  if (!assignees.length && component && cfg.rules.component_leads) {
    const c = cfg.components.find(x => x.id === component)!
    assignees = c.leads.filter(id => supers.includes(id))
    if (assignees.length) leadNote = ` (Standard der Komponente ${c.name})`
  }
  const names = await superuserNames(db, assignees)
  const t = { checklist: [] as TicketCheckItem[], priority: i.priority as WishPriority, labels: i.labels, dueOn: i.dueOn }
  const applied: string[] = []
  const chosen = [
    ...i.presetIds.map(id => cfg.presets.find(p => p.id === id)).filter(p => !!p),
    ...presetsFor(cfg, i.kind, component).filter(p => p.auto === 'create' && !i.presetIds.includes(p.id)),
  ]
  for (const p of chosen) applied.push(`Preset „${p.name}“ angewendet: ${applyPreset(t, p, now)} Punkte`)
  const statusChanged = i.status !== 'new'
  const created = await insertWish(db, actor, {
    kind: i.kind, title: i.title, body: i.body, status: i.status, stage: i.status, priority: t.priority,
    statusChangedAt: statusChanged ? now : null, statusChangedById: statusChanged ? actor.id : null, createdAt: now,
    component, labels: t.labels.length ? t.labels : null, fields: Object.keys(fields).length ? fields : null,
    checklist: t.checklist.length ? t.checklist : null, epicId: i.epicId, releaseId: i.releaseId, dueOn: t.dueOn, points: i.points,
  }, i.fileIds)
  if (assignees.length) await db.insert(s.portalWishAssignee).values(assignees.map(memberId => ({ wishId: created.id, memberId, createdAt: now })))
  await db.insert(s.portalWishWatcher).values({ wishId: created.id, memberId: actor.id })
  const who = assignees.map(id => names.get(id)!).join(', ')
  await db.insert(s.portalWishEntry).values([
    { wishId: created.id, authorId: actor.id, type: 'event', internal: true, body: `Im Ticket-Board angelegt${who ? ` · Zuständig: ${who}${leadNote}` : ''}`, createdAt: now },
    ...applied.map(body => ({ wishId: created.id, type: 'event' as const, internal: true, body, createdAt: now })),
  ])
  await notifyAssigned(db, actor, assignees, created.key, i.title, now)
  await notifyCritical(db, cfg, actor, { kind: i.kind, priority: t.priority, key: created.key, title: i.title, assignees }, now)
  return created
}

/** Regel „Kritisch“: neuer Fehler mit Priorität Kritisch → Glocke an alle Superuser (aus: nur an Zuständige) */
async function notifyCritical(db: Db, cfg: TicketConfig, actor: Actor, t: { kind: WishKind, priority: WishPriority, key: string, title: string, assignees: readonly number[] }, now: Date) {
  if (t.kind !== 'bug' || t.priority !== 'crit') return
  const to = (cfg.rules.crit_all ? await superuserIds(db) : [...t.assignees]).filter(id => id !== actor.id)
  if (!to.length) return
  await notifyMembers(db, to, {
    title: `${t.key} „${t.title}“: kritischer Fehler`.slice(0, 160),
    body: `${actor.callsign} hat den Fehler als kritisch eingestuft.`,
    link: `/entwickler/tickets?t=${t.key}`,
    dedupeKey: `ticket-crit:${t.key}`,
  }, now)
}

/** Presets mit „automatisch“ (beim Anlegen bzw. beim Wechsel nach In Arbeit) auf ein Ticket anwenden; Einträge im Verlauf */
async function applyAutoPresets(db: Db, cfg: TicketConfig, wishId: number, when: 'create' | 'progress', now: Date) {
  const [w] = await db.select().from(s.portalWish).where(eq(s.portalWish.id, wishId))
  if (!w || !cfg.sys.subtasks.on) return []
  const list = presetsFor(cfg, w.kind, w.component).filter(p => p.auto === when)
  if (!list.length) return []
  const t = { checklist: w.checklist ?? [], priority: w.priority, labels: w.labels ?? [], dueOn: w.dueOn }
  const notes: string[] = []
  for (const p of list) {
    const n = applyPreset(t, p, now)
    if (n) notes.push(`Preset „${p.name}“ angewendet: ${n} Punkte (${when === 'create' ? 'beim Anlegen' : 'Wechsel nach In Arbeit'})`)
  }
  if (!notes.length) return []
  await db.update(s.portalWish).set({ checklist: t.checklist, priority: t.priority, labels: t.labels.length ? t.labels : null, dueOn: t.dueOn }).where(eq(s.portalWish.id, wishId))
  await db.insert(s.portalWishEntry).values(notes.map(body => ({ wishId, type: 'event' as const, internal: true, body, createdAt: now })))
  return notes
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

/** Glocke an Beobachter (ohne die handelnde Person und ohne die, die schon eine Nachricht bekommen) */
async function notifyWatchers(db: Db, actorId: number | null, wishId: number, key: string, title: string, body: string, skip: readonly number[], now: Date) {
  const rows = await db.select({ id: s.portalWishWatcher.memberId }).from(s.portalWishWatcher).where(eq(s.portalWishWatcher.wishId, wishId))
  const to = rows.map(r => r.id).filter(id => id !== actorId && !skip.includes(id))
  if (!to.length) return []
  await notifyMembers(db, to, { title: `${key} „${title}“: geändert`.slice(0, 160), body, link: `/entwickler/tickets?t=${key}` }, now)
  return to
}

/** @Rufname in Kommentaren: Glocke an erwähnte Superuser (nicht an sich selbst) */
/** Superuser, die im Text mit @Rufname erwähnt sind (ohne Verfasser und `skip`) */
async function mentionedSuperusers(db: Db, actor: Actor, text: string, skip: readonly number[]) {
  if (!text.includes('@')) return []
  const rows = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
    .where(and(eq(s.member.isSuperuser, true), eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
  const lower = text.toLowerCase()
  return rows.filter(r => r.id !== actor.id && !skip.includes(r.id) && new RegExp(`(^|\\s)@${r.callsign.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u').test(lower)).map(r => r.id)
}

async function notifyMentions(db: Db, actor: Actor, text: string, key: string, title: string, skip: readonly number[], now: Date) {
  const to = await mentionedSuperusers(db, actor, text, skip)
  if (!to.length) return []
  await notifyMembers(db, to, { title: `${key} „${title}“: ${actor.callsign} hat dich erwähnt`.slice(0, 160), body: text.slice(0, 500), link: `/entwickler/tickets?t=${key}` }, now)
  return to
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
  const tc = await loadTicketConfig(db)
  const relIds = [...new Set(rows.map(r => r.releaseId).filter((x): x is number => x !== null))]
  const rels = relIds.length ? await db.select({ id: s.portalRelease.id, name: s.portalRelease.name, state: s.portalRelease.state }).from(s.portalRelease).where(inArray(s.portalRelease.id, relIds)) : []
  /** Was die Person zusätzlich sieht: Bereich, Felder mit „Person sieht/füllt aus“, „Kommt mit“ */
  const facts = (r: (typeof rows)[number]) => {
    const out: { label: string, value: string }[] = []
    const comp = tc.sys.component.on && tc.sys.component.member !== 'none' && r.component ? tc.components.find(c => c.id === r.component) : null
    if (comp) out.push({ label: 'Bereich', value: comp.name })
    for (const f of fieldsForKind(tc, r.kind).filter(x => x.member !== 'none' && x.type !== 'person')) {
      const v = fmtFieldValue(f, r.fields?.[f.id])
      if (v) out.push({ label: f.name, value: v })
    }
    const rel = tc.sys.release.on && tc.sys.release.member !== 'none' && !isWishClosed(r.status) ? rels.find(x => x.id === r.releaseId) : null
    if (rel && rel.state !== 'live') out.push({ label: 'Kommt mit', value: rel.state === 'next' ? 'dem nächsten Update' : rel.name })
    return out
  }
  return rows.map(r => ({
    facts: facts(r),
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
    /** Rückfrage: das Ticket wartet auf die Person */
    waiting: !isWishClosed(r.status) && stageOf(tc, r.status, r.stage).wait,
    ship: shipState(pulls.filter(p => p.wishId === r.id).map(p => briefs.get(p.number)?.state ?? 'unknown')),
    entries: entries.filter(e => e.wishId === r.id).map(e => ({
      id: e.id, type: e.type, body: e.body, createdAt: e.createdAt, editedAt: e.editedAt,
      by: e.authorId === memberId ? 'Du' : e.authorId ? (names.get(e.authorId) ?? 'Gelöschtes Mitglied') : (e.type === 'event' ? 'System' : 'Gelöschtes Mitglied'),
      mine: e.authorId === memberId,
    })),
    files: files.filter(f => f.wishId === r.id).map(f => ({ id: f.id, name: f.name, mime: f.mime, bytes: f.bytes, mine: f.uploaderId === memberId })),
  }))
}

/** Eigene Tickets mit offener Rückfrage (Warte-Stand, noch nicht beantwortet) für „Wartet auf dich“ im Dashboard */
export async function waitingWishes(db: Db, memberId: number) {
  const tc = await loadTicketConfig(db)
  const wait = tc.stages.filter(x => x.wait).map(x => x.id)
  if (!wait.length) return []
  const rows = await db.select({ id: s.portalWish.id, kind: s.portalWish.kind, seq: s.portalWish.seq, title: s.portalWish.title, status: s.portalWish.status, stage: s.portalWish.stage })
    .from(s.portalWish)
    .where(and(eq(s.portalWish.memberId, memberId), inArray(s.portalWish.stage, wait), eq(s.portalWish.memberReplied, false), inArray(s.portalWish.status, ['new', 'planned', 'progress'])))
    .orderBy(s.portalWish.stageChangedAt, s.portalWish.id)
  return rows.filter(r => stageOf(tc, r.status, r.stage).wait).map(r => ({ id: r.id, key: wishKey(r.kind, r.seq), title: r.title }))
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
  // Workflow: Antwort auf eine Rückfrage schiebt das Ticket zurück (Standard: Rückfrage → Antwort erhalten)
  const cfg = await loadTicketConfig(db)
  const cur = stageOf(cfg, w.status, w.stage)
  const target = replyTarget(cfg, w.kind, cur)
  await db.transaction(async (tx) => {
    const files = await attachStaged(tx, actor.id, wishId, input.fileIds.map(id => ({ id, internal: false })))
    const text = [input.body, files ? `+ ${files} ${files === 1 ? 'Datei' : 'Dateien'}` : ''].filter(Boolean).join('\n\n')
    await tx.insert(s.portalWishEntry).values({ wishId, authorId: actor.id, type: 'comment', body: text, createdAt: now })
    const set: Partial<typeof s.portalWish.$inferInsert> = { memberReplied: true, reminderStep: 0 }
    if (target) {
      Object.assign(set, { stage: target.id, stageChangedAt: now })
      if (target.base !== w.status) Object.assign(set, { status: target.base, statusChangedAt: now, statusChangedById: null })
      const rows: (typeof s.portalWishEntry.$inferInsert)[] = [{ wishId, type: 'event', internal: true, body: `Stand ${cur.name} → ${target.name} (Antwort der Person)`, createdAt: now }]
      if (target.base !== w.status) rows.push({ wishId, type: 'event', internal: false, body: `Stand ${WISH_STATUS_LABEL[w.status]} → ${WISH_STATUS_LABEL[target.base]}`, createdAt: now })
      await tx.insert(s.portalWishEntry).values(rows)
    }
    await tx.update(s.portalWish).set(set).where(eq(s.portalWish.id, wishId))
  })
  let assignees = (await db.select({ id: s.portalWishAssignee.memberId }).from(s.portalWishAssignee).where(eq(s.portalWishAssignee.wishId, wishId)))
    .map(r => r.id).filter(id => id !== actor.id)
  // Niemand zuständig: wer zuletzt öffentlich geantwortet hat (meist die Rückfrage), bekommt die Antwort
  if (!assignees.length) {
    const [last] = await db.select({ authorId: s.portalWishEntry.authorId }).from(s.portalWishEntry)
      .where(and(eq(s.portalWishEntry.wishId, wishId), eq(s.portalWishEntry.type, 'comment'), eq(s.portalWishEntry.internal, false), sql`${s.portalWishEntry.authorId} <> ${actor.id}`))
      .orderBy(desc(s.portalWishEntry.createdAt), desc(s.portalWishEntry.id)).limit(1)
    const supers = await superuserIds(db)
    if (last?.authorId && supers.includes(last.authorId)) assignees = [last.authorId]
  }
  const what = cur.wait ? 'Antwort' : 'Nachfrage'
  if (assignees.length) {
    await notifyMembers(db, assignees, {
      title: `${key} „${w.title}“: ${what} von ${actor.callsign}`.slice(0, 160),
      body: [input.body || 'Neue Datei im Ticket.', target ? `Stand → ${target.name}` : ''].filter(Boolean).join('\n\n'),
      link: `/entwickler/tickets?t=${key}`,
    }, now)
  }
  await notifyWatchers(db, actor.id, wishId, key, w.title, `${what} von ${actor.callsign}: ${(input.body || 'neue Datei').slice(0, 300)}`, assignees, now)
  return { ok: true, stage: target?.name ?? null }
}

export const EditEntryInput = z.object({
  body: z.string().trim().min(1, 'Der Text darf nicht leer sein.').max(5000),
})
export type EditEntryInput = z.infer<typeof EditEntryInput>

/**
 * Eigenen Kommentar nachträglich ändern (Tippfehler, falscher Satz). Ereignisse bleiben unveränderlich, fremde Kommentare
 * auch. Im Board (`board`) darf ein Superuser seine Notizen und Antworten ändern; die Person auf „Mein Feedback“ nur ihre
 * eigenen öffentlichen Nachfragen, solange das Ticket offen ist. Niemand bekommt eine Glocke, nur neu @Erwähnte
 * (wie beim Speichern); der Eintrag trägt danach „bearbeitet“.
 */
export async function editWishEntry(db: Db, actor: Actor, wishId: number, entryId: number, input: EditEntryInput, opts: { board: boolean }, now = new Date()) {
  const [row] = await db.select({ e: s.portalWishEntry, w: { memberId: s.portalWish.memberId, status: s.portalWish.status, kind: s.portalWish.kind, seq: s.portalWish.seq, title: s.portalWish.title } })
    .from(s.portalWishEntry).innerJoin(s.portalWish, eq(s.portalWish.id, s.portalWishEntry.wishId))
    .where(and(eq(s.portalWishEntry.id, entryId), eq(s.portalWishEntry.wishId, wishId)))
  if (!row) throw new ServiceError('Eintrag nicht gefunden.', 404)
  const { e, w } = row
  if (e.type !== 'comment') throw new ServiceError('Nur Kommentare lassen sich bearbeiten, keine Ereignisse.', 400)
  if (e.authorId !== actor.id) throw new ServiceError('Nur eigene Kommentare lassen sich bearbeiten.', 403)
  if (!opts.board) {
    if (w.memberId !== actor.id || e.internal) throw new ServiceError('Eintrag nicht gefunden.', 404)
    if (isWishClosed(w.status)) throw new ServiceError('Das Ticket ist abgeschlossen.', 400)
  }
  const body = input.body
  if (body === e.body) return { ok: true, changed: false }
  await db.update(s.portalWishEntry).set({ body, editedAt: now }).where(eq(s.portalWishEntry.id, entryId))
  // Nur wer neu dazukommt, bekommt die Erwähnungs-Glocke (die alten haben sie schon)
  if (opts.board && body.includes('@')) {
    const before = await mentionedSuperusers(db, actor, e.body, [])
    await notifyMentions(db, actor, body, wishKey(w.kind, w.seq), w.title, before, now)
  }
  return { ok: true, changed: true }
}

/* ---------- Board (Superuser) ---------- */

/** Alle Tickets fürs Board mit Verlauf, Dateien, PR-Stand, Namen und der Liste der Superuser (Zuständig) */
export async function allWishes(db: Db, cfg: GithubConfig | null = null) {
  const rows = await db.select().from(s.portalWish).orderBy(desc(s.portalWish.createdAt), desc(s.portalWish.id))
  const ids = rows.map(r => r.id)
  const [entries, files, pulls, supers, assigned, watchers, links, config, epics, releases] = await Promise.all([
    ids.length ? db.select().from(s.portalWishEntry).where(inArray(s.portalWishEntry.wishId, ids)).orderBy(s.portalWishEntry.createdAt, s.portalWishEntry.id) : [],
    ids.length
      ? db.select({ id: s.portalWishFile.id, wishId: s.portalWishFile.wishId, name: s.portalWishFile.name, mime: s.upload.mime, bytes: s.upload.bytes, internal: s.portalWishFile.internal, uploaderId: s.portalWishFile.uploaderId, createdAt: s.portalWishFile.createdAt })
          .from(s.portalWishFile).innerJoin(s.upload, eq(s.upload.id, s.portalWishFile.uploadId)).where(and(inArray(s.portalWishFile.wishId, ids), eq(s.portalWishFile.staged, false))).orderBy(s.portalWishFile.id)
      : [],
    ids.length ? db.select().from(s.portalWishPull).where(inArray(s.portalWishPull.wishId, ids)) : [],
    db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
      .where(and(eq(s.member.isSuperuser, true), eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).orderBy(s.member.callsign),
    ids.length ? db.select().from(s.portalWishAssignee).where(inArray(s.portalWishAssignee.wishId, ids)).orderBy(s.portalWishAssignee.createdAt) : [],
    ids.length ? db.select().from(s.portalWishWatcher).where(inArray(s.portalWishWatcher.wishId, ids)) : [],
    db.select().from(s.portalWishLink).orderBy(s.portalWishLink.createdAt),
    loadTicketConfig(db),
    loadEpics(db),
    loadReleases(db),
  ])
  const names = await namesOf(db, [...rows.flatMap(r => [r.memberId, r.statusChangedById]), ...assigned.map(a => a.memberId), ...entries.map(e => e.authorId), ...files.map(f => f.uploaderId)])
  const briefs = await pullBriefs(cfg, [...new Set(pulls.map(p => p.number))])
  const counts: Record<WishStatus, number> = { new: 0, planned: 0, progress: 0, done: 0, declined: 0 }
  for (const r of rows) counts[r.status] += 1
  const nameOf = (id: number | null) => (id ? (names.get(id) ?? null) : null)
  const byId = new Map(rows.map(r => [r.id, r]))
  const linksOf = (id: number) => links.filter(l => l.fromId === id || l.toId === id).flatMap((l) => {
    const otherId = l.fromId === id ? l.toId : l.fromId
    const o = byId.get(otherId)
    if (!o) return []
    const view = linkView(l.type, l.fromId, id)
    return [{ view, label: TICKET_LINK_LABEL[view], id: otherId, key: wishKey(o.kind, o.seq), title: o.title, status: o.status, stage: stageOf(config, o.status, o.stage).id }]
  })
  return {
    counts,
    config,
    epics,
    releases,
    superusers: supers.map(x => ({ id: x.id, name: x.callsign })),
    wishes: rows.map(r => ({
      stage: stageOf(config, r.status, r.stage).id,
      component: r.component,
      labels: r.labels ?? [],
      fields: r.fields ?? {},
      checklist: r.checklist ?? [],
      epicId: r.epicId,
      releaseId: r.releaseId,
      dueOn: r.dueOn,
      points: r.points,
      rank: r.backlogRank,
      watcherIds: watchers.filter(x => x.wishId === r.id).map(x => x.memberId),
      links: linksOf(r.id),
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
      stageChangedAt: r.stageChangedAt ?? r.statusChangedAt ?? r.createdAt,
      createdAt: r.createdAt,
      by: nameOf(r.memberId),
      memberId: r.memberId,
      statusChangedAt: r.statusChangedAt,
      statusChangedBy: nameOf(r.statusChangedById),
      pulls: pulls.filter(p => p.wishId === r.id).map(p => briefs.get(p.number)!).sort((a, b) => a.number - b.number),
      entries: entries.filter(e => e.wishId === r.id).map(e => ({
        id: e.id, type: e.type, internal: e.internal, body: e.body, createdAt: e.createdAt, editedAt: e.editedAt, authorId: e.authorId,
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
 * Ticket speichern (Superuser): alles in einem Schritt. Verlauf bekommt ein öffentliches Ereignis (Stand, Art, Titel,
 * Felder, die die Person sieht, öffentliche Dateien) und ein internes (alles andere), dazu ggf. den Kommentar.
 * Die einreichende Person bekommt höchstens eine Systemnachricht, Beobachter eine Glocke.
 */
export async function updateWish(db: Db, actor: Actor, id: number, raw: UpdateInput, now = new Date(), link?: WishPrLink | null) {
  const input = UpdateInput.parse(raw)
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

type ParsedUpdate = z.infer<typeof UpdateInput>
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const fmtDay = (d: string | null) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : 'keins')

async function updateOnce(db: Db, actor: Actor, id: number, input: ParsedUpdate, now: Date, link?: WishPrLink | null) {
  const cfg = await loadTicketConfig(db)
  const supers = await superuserIds(db)
  const result = await db.transaction(async (tx) => {
    const [w] = await tx.select().from(s.portalWish).where(eq(s.portalWish.id, id))
    if (!w) throw new ServiceError('Ticket nicht gefunden.', 404)
    const set: Partial<typeof s.portalWish.$inferInsert> = { memberReplied: false }
    const pub: string[] = []
    const intern: string[] = []
    /** Zeilen für die Nachricht an die Person (außer Stand, Antwort, Dateien) */
    const visible: string[] = []
    let key = wishKey(w.kind, w.seq)
    const kind = input.kind ?? w.kind

    if (input.kind && input.kind !== w.kind) {
      const seq = await nextSeq(tx, input.kind)
      const old = key
      key = wishKey(input.kind, seq)
      Object.assign(set, { kind: input.kind, seq, formerKey: old })
      await retireSeq(tx, w.kind, w.seq)
      pub.push(`Art ${WISH_KIND_LABEL[w.kind]} → ${WISH_KIND_LABEL[input.kind]} (${old} → ${key})`)
    }
    if (input.title && input.title !== w.title) {
      set.title = input.title
      pub.push(`Titel geändert`)
      visible.push(`Titel: ${input.title}`)
    }

    // Stand: Stage (Spalte) und Grundstand
    const fromStage = stageOf(cfg, w.status, w.stage)
    let toStage = fromStage
    if (input.stage !== undefined) {
      const st = cfg.stages.find(x => x.id === input.stage)
      if (!st) throw new ServiceError('Unbekannter Stand.', 400)
      toStage = st
    }
    else if (input.status !== undefined && input.status !== w.status) {
      toStage = stageOf(cfg, input.status, null)
    }
    const statusChanged = toStage.base !== w.status
    const comment = input.comment ?? ''
    /** Ticket wechselt mit diesem Speichern in einen Warte-Stand (Rückfrage an die Person) */
    let asked = false
    let selfAssign = false
    if (toStage.id !== fromStage.id || statusChanged) {
      // Workflow: streng nur Übergänge; Pflichtnachricht (Rückfrage); „mir zuweisen“
      const mv = checkMove(cfg, kind, fromStage.id, toStage.id, {
        transitionId: input.transition ?? null,
        publicComment: !!comment && !input.internal,
        hasMember: w.memberId !== null && w.memberId !== actor.id,
      })
      if (mv.error) throw new ServiceError(mv.error, 400)
      if (mv.transition) {
        intern.push(`Übergang „${mv.transition.name}“`)
        selfAssign = mv.transition.assignMe
      }
      asked = toStage.wait && !fromStage.wait && w.memberId !== null && w.memberId !== actor.id
      set.stage = toStage.id
      set.stageChangedAt = now
      if (toStage.wait) set.reminderStep = 0
      if (statusChanged) Object.assign(set, { status: toStage.base, statusChangedAt: now, statusChangedById: actor.id })
      const line = `Stand ${fromStage.name} → ${toStage.name}`
      if (statusChanged) pub.push(`Stand ${WISH_STATUS_LABEL[w.status]} → ${WISH_STATUS_LABEL[toStage.base]}`)
      if (!statusChanged || fromStage.name !== WISH_STATUS_LABEL[w.status] || toStage.name !== WISH_STATUS_LABEL[toStage.base]) intern.push(line)
      if (asked) pub.push('Rückfrage an dich')
    }
    else if (input.transition) throw new ServiceError('Übergang ohne Wechsel des Stands.', 400)

    if (input.priority && input.priority !== w.priority) {
      set.priority = input.priority
      intern.push(`Priorität ${WISH_PRIORITY_LABEL[input.priority]}`)
    }

    // Komponente (Regel: Standard-Zuständige, wenn noch niemand zuständig ist)
    let leadIds: number[] = []
    if (input.component !== undefined && input.component !== w.component) {
      const c = input.component === null ? null : cfg.components.find(x => x.id === input.component)
      if (input.component !== null && !c) throw new ServiceError('Unbekannte Komponente.', 400)
      set.component = c?.id ?? null
      intern.push(`Komponente: ${c?.name ?? 'keine'}`)
      if (cfg.sys.component.member !== 'none' && c) visible.push(`Bereich: ${c.name}`)
      if (c && cfg.rules.component_leads) leadIds = c.leads.filter(x => supers.includes(x))
    }
    if (input.labels && !sameJson([...input.labels].sort(), [...(w.labels ?? [])].sort())) {
      set.labels = input.labels.length ? input.labels : null
      intern.push(`Labels: ${input.labels.length ? input.labels.map(l => `#${l}`).join(' ') : 'keine'}`)
    }

    // Eigene Felder (nur die genannten)
    if (input.fields) {
      const vals = checkFields(cfg, kind, input.fields, supers, () => true)
      const next = { ...(w.fields ?? {}) }
      const supersNames = await namesOf(tx, Object.values(vals).filter((v): v is number => typeof v === 'number'))
      for (const [fid, v] of Object.entries(vals)) {
        if (sameJson(next[fid], v)) continue
        const f = cfg.fields.find(x => x.id === fid)!
        if (v === null) delete next[fid]
        else next[fid] = v
        const shown = fmtFieldValue(f, v, n => supersNames.get(n) ?? '?') || 'leer'
        intern.push(`${f.name}: ${shown}`)
        if (f.member !== 'none' && f.type !== 'person') visible.push(`${f.name}: ${shown}`)
      }
      set.fields = Object.keys(next).length ? next : null
    }

    // Checkliste; Presets anwenden (von Hand oder automatisch beim Wechsel nach In Arbeit)
    let checklist: TicketCheckItem[] = w.checklist ?? []
    if (input.checklist) {
      const c = cleanChecklist(input.checklist)
      if (!c) throw new ServiceError('Checkliste ungültig.', 400)
      if (!sameJson(c, checklist)) {
        const done = c.filter(x => x.d && !checklist.find(o => o.id === x.id)?.d).length
        intern.push(`Checkliste: ${c.filter(x => x.d).length}/${c.length}${done ? ` (+${done} erledigt)` : ''}`)
      }
      checklist = c
    }
    const pre = { checklist, priority: (set.priority ?? w.priority) as WishPriority, labels: (set.labels !== undefined ? set.labels ?? [] : w.labels ?? []) as string[], dueOn: input.dueOn !== undefined ? input.dueOn : w.dueOn }
    const presets = [
      ...(input.presetIds ?? []).map(pid => cfg.presets.find(p => p.id === pid)).filter(p => !!p),
      ...(statusChanged && toStage.base === 'progress' && !toStage.wait && (w.status === 'new' || w.status === 'planned') && cfg.sys.subtasks.on
        ? presetsFor(cfg, kind, (set.component !== undefined ? set.component : w.component) ?? null).filter(p => p.auto === 'progress' && !(input.presetIds ?? []).includes(p.id))
        : []),
    ]
    for (const p of presets) {
      const n = applyPreset(pre, p, now)
      const manual = (input.presetIds ?? []).includes(p.id)
      // automatisch ohne neue Punkte (schon vorhanden): nichts in den Verlauf
      if (n || manual) intern.push(`Preset „${p.name}“ angewendet: ${n} Punkte${manual ? '' : ' (Wechsel nach In Arbeit)'}`)
    }
    if (presets.length) {
      if (pre.priority !== (set.priority ?? w.priority)) set.priority = pre.priority
      set.labels = pre.labels.length ? pre.labels : null
      if (pre.dueOn !== w.dueOn && input.dueOn === undefined) set.dueOn = pre.dueOn
    }
    if (!sameJson(pre.checklist, w.checklist ?? [])) set.checklist = pre.checklist.length ? pre.checklist : null
    // Offene Pflichtpunkte fragen nur nach (die Oberfläche zeigt sie), sperren nicht; der Verlauf hält es fest
    if (toStage.id !== fromStage.id) {
      const open = openRequiredFor(pre.checklist, toStage)
      if (open.length) intern.push(`Trotz ${open.length} offener Pflichtpunkte nach „${toStage.name}“`)
    }

    if (input.epicId !== undefined && input.epicId !== w.epicId) {
      if (input.epicId !== null) {
        const [e] = await tx.select({ seq: s.portalEpic.seq, title: s.portalEpic.title }).from(s.portalEpic).where(eq(s.portalEpic.id, input.epicId))
        if (!e) throw new ServiceError('Epic nicht gefunden.', 404)
        intern.push(`Epic: ${epicKey(e.seq)} ${e.title}`)
      }
      else intern.push('Epic: keins')
      set.epicId = input.epicId
    }
    if (input.releaseId !== undefined && input.releaseId !== w.releaseId) {
      if (input.releaseId !== null) {
        const [r] = await tx.select({ name: s.portalRelease.name, state: s.portalRelease.state }).from(s.portalRelease).where(eq(s.portalRelease.id, input.releaseId))
        if (!r) throw new ServiceError('Release nicht gefunden.', 404)
        intern.push(`Release: ${r.name}`)
        if (cfg.sys.release.member !== 'none' && r.state !== 'live') visible.push(`Kommt mit: ${r.state === 'next' ? 'dem nächsten Update' : r.name}`)
      }
      else intern.push('Release: Backlog')
      set.releaseId = input.releaseId
    }
    if (input.dueOn !== undefined && input.dueOn !== w.dueOn) {
      set.dueOn = input.dueOn
      set.dueNotifiedAt = null
      intern.push(`Fällig: ${fmtDay(input.dueOn)}`)
    }
    if (input.points !== undefined && input.points !== w.points) {
      set.points = input.points
      intern.push(`Schätzung: ${input.points ?? '–'}`)
    }

    // Zuständige (dazu Standard-Zuständige der Komponente, wenn sonst niemand zuständig wäre)
    let assignedNow: number[] = []
    const before = (await tx.select({ id: s.portalWishAssignee.memberId }).from(s.portalWishAssignee).where(eq(s.portalWishAssignee.wishId, id))).map(r => r.id)
    let nextAssignees = input.assigneeIds ?? before
    if (selfAssign && !nextAssignees.includes(actor.id) && supers.includes(actor.id)) nextAssignees = [...nextAssignees, actor.id]
    if (leadIds.length && !nextAssignees.length) {
      nextAssignees = leadIds
      intern.push('Zuständig: Standard der Komponente')
    }
    if (nextAssignees !== before) {
      assignedNow = nextAssignees.filter(m => !before.includes(m))
      const removed = before.filter(m => !nextAssignees.includes(m))
      const names = await namesOf(tx, [...assignedNow, ...removed])
      // Neu Zugewiesene müssen Superuser sein; wer es nicht mehr ist, lässt sich trotzdem austragen
      await superuserNames(tx, assignedNow)
      if (removed.length) await tx.delete(s.portalWishAssignee).where(and(eq(s.portalWishAssignee.wishId, id), inArray(s.portalWishAssignee.memberId, removed)))
      if (assignedNow.length) await tx.insert(s.portalWishAssignee).values(assignedNow.map(memberId => ({ wishId: id, memberId, createdAt: now })))
      if (assignedNow.length || removed.length) {
        const parts = [...assignedNow.map(m => `+ ${names.get(m) ?? '?'}`), ...removed.map(m => `− ${names.get(m) ?? '?'}`)]
        intern.push(`Zuständig: ${parts.join(', ')}${nextAssignees.length ? '' : ' (jetzt niemand)'}`)
      }
    }
    if (input.watcherIds) {
      const was = (await tx.select({ id: s.portalWishWatcher.memberId }).from(s.portalWishWatcher).where(eq(s.portalWishWatcher.wishId, id))).map(r => r.id)
      const add = input.watcherIds.filter(m => !was.includes(m))
      const removed = was.filter(m => !input.watcherIds!.includes(m))
      if (add.some(m => !supers.includes(m))) throw new ServiceError('Beobachten können nur Superuser.', 400)
      if (removed.length) await tx.delete(s.portalWishWatcher).where(and(eq(s.portalWishWatcher.wishId, id), inArray(s.portalWishWatcher.memberId, removed)))
      if (add.length) await tx.insert(s.portalWishWatcher).values(add.map(memberId => ({ wishId: id, memberId })))
    }

    // Verknüpfungen (ganze Liste aus Sicht dieses Tickets); Regel „Duplikat“ lehnt ab
    let duplicateOf: string | null = null
    if (input.links) {
      const want = input.links.filter(l => l.id !== id).map(l => ({ ...linkStore(l.view as TicketLinkView, id, l.id), view: l.view }))
      const pairs = new Set<string>()
      for (const l of want) {
        const k = [l.from, l.to].sort((a, b) => a - b).join('-')
        if (pairs.has(k)) throw new ServiceError('Ein Ticket ist doppelt verknüpft.', 400)
        pairs.add(k)
      }
      const others = [...new Set(want.map(l => (l.from === id ? l.to : l.from)))]
      const found = others.length ? await tx.select({ id: s.portalWish.id, kind: s.portalWish.kind, seq: s.portalWish.seq }).from(s.portalWish).where(inArray(s.portalWish.id, others)) : []
      if (found.length !== others.length) throw new ServiceError('Ein verknüpftes Ticket gibt es nicht mehr.', 404)
      const keyOf = (oid: number) => {
        const o = found.find(x => x.id === oid)!
        return wishKey(o.kind, o.seq)
      }
      const old = await tx.select().from(s.portalWishLink).where(sql`${s.portalWishLink.fromId} = ${id} OR ${s.portalWishLink.toId} = ${id}`)
      const same = (a: { from: number, to: number, type: string }, b: typeof old[number]) => a.from === b.fromId && a.to === b.toId && a.type === b.type
      const added = want.filter(l => !old.some(o => same(l, o)))
      const removed = old.filter(o => !want.some(l => same(l, o)))
      for (const o of removed) await tx.delete(s.portalWishLink).where(and(eq(s.portalWishLink.fromId, o.fromId), eq(s.portalWishLink.toId, o.toId)))
      for (const l of added) {
        // Gegenrichtung desselben Paars ersetzen (Primärschlüssel je Richtung)
        await tx.delete(s.portalWishLink).where(and(eq(s.portalWishLink.fromId, l.to), eq(s.portalWishLink.toId, l.from)))
        await tx.insert(s.portalWishLink).values({ fromId: l.from, toId: l.to, type: l.type, createdAt: now })
      }
      for (const l of added) intern.push(`Verknüpft: ${TICKET_LINK_LABEL[l.view as TicketLinkView]} ${keyOf(l.from === id ? l.to : l.from)}`)
      for (const o of removed) intern.push(`Verknüpfung gelöst: ${keyOf(o.fromId === id ? o.toId : o.fromId)}`)
      const dup = added.find(l => l.type === 'duplicates' && l.from === id)
      if (dup && cfg.rules.duplicate && !isWishClosed(w.status) && toStage.base !== 'declined') {
        duplicateOf = keyOf(dup.to)
        const declined = stageOf(cfg, 'declined', null)
        set.stage = declined.id
        set.stageChangedAt = now
        Object.assign(set, { status: 'declined', statusChangedAt: now, statusChangedById: actor.id })
        pub.push(`Stand ${WISH_STATUS_LABEL[w.status]} → ${WISH_STATUS_LABEL.declined} (Duplikat von ${duplicateOf})`)
      }
    }

    let addedPulls: number[] = []
    if (input.pulls) {
      const beforeP = (await tx.select({ n: s.portalWishPull.number }).from(s.portalWishPull).where(eq(s.portalWishPull.wishId, id))).map(r => r.n)
      const next = [...new Set(input.pulls)]
      const added = next.filter(n => !beforeP.includes(n))
      const removed = beforeP.filter(n => !next.includes(n))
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

    if (comment && !input.internal) set.reminderStep = 0
    await tx.update(s.portalWish).set(set).where(eq(s.portalWish.id, id))
    const rows: (typeof s.portalWishEntry.$inferInsert)[] = []
    if (pub.length) rows.push({ wishId: id, authorId: actor.id, type: 'event', internal: false, body: pub.join(' · '), createdAt: now })
    if (intern.length) rows.push({ wishId: id, authorId: actor.id, type: 'event', internal: true, body: intern.join(' · '), createdAt: now })
    if (comment) rows.push({ wishId: id, authorId: actor.id, type: 'comment', internal: input.internal, body: comment, createdAt: now })
    if (rows.length) await tx.insert(s.portalWishEntry).values(rows)

    const finalStatus = (set.status ?? w.status) as WishStatus
    const changed = rows.length > 0 || (w.memberReplied && !set.memberReplied)
    const msg = wishNotification({
      kind, key, title: set.title ?? w.title, status: finalStatus,
      statusChanged: finalStatus !== w.status, comment: input.internal ? '' : comment, publicFiles: pubFiles,
      shippedNote: duplicateOf ? `Das gibt es schon als eigenes Ticket (${duplicateOf}); dort geht es weiter.` : undefined,
      changes: visible,
      asked: asked && !duplicateOf,
      waiting: !duplicateOf && stageOf(cfg, finalStatus, (set.stage ?? w.stage) as string | null).wait,
    })
    const summary = [...pub, ...intern].join(' · ') || (comment ? `${input.internal ? 'Interne Notiz' : 'Antwort'}: ${comment.slice(0, 200)}` : '')
    const becameCrit = set.priority === 'crit' && finalStatus === 'new'
    return { changed, key, kind, memberId: w.memberId, msg, assignedNow, addedPulls, title: set.title ?? w.title, summary, comment, becameCrit, assignees: nextAssignees }
  })
  await notifyAssigned(db, actor, result.assignedNow, result.key, result.title, now)
  const mentioned = result.comment ? await notifyMentions(db, actor, result.comment, result.key, result.title, result.assignedNow, now) : []
  if (result.changed && result.summary) await notifyWatchers(db, actor.id, id, result.key, result.title, `${actor.callsign}: ${result.summary}`.slice(0, 1000), [...result.assignedNow, ...mentioned], now)
  if (result.becameCrit) await notifyCritical(db, cfg, actor, { kind: result.kind, priority: 'crit', key: result.key, title: result.title, assignees: result.assignees }, now)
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

/* ---------- Massenbearbeitung (Liste) ---------- */

export const BulkInput = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(100),
  stage: z.string().max(32).optional(),
  priority: z.enum(WISH_PRIORITIES).optional(),
  /** Zuständige ergänzen */
  addAssignee: z.number().int().positive().optional(),
  releaseId: z.number().int().positive().nullable().optional(),
  epicId: z.number().int().positive().nullable().optional(),
  addLabel: z.string().max(40).optional(),
  notify: z.boolean().default(true),
})
export type BulkInput = z.input<typeof BulkInput>

/** Mehrere Tickets ändern: je Ticket ein normales Speichern (höchstens eine Nachricht je Ticket) */
export async function bulkUpdate(db: Db, actor: Actor, raw: BulkInput, now = new Date()) {
  const i = BulkInput.parse(raw)
  const rows = await db.select({ id: s.portalWish.id, labels: s.portalWish.labels }).from(s.portalWish).where(inArray(s.portalWish.id, i.ids))
  const assignees = i.addAssignee ? await db.select().from(s.portalWishAssignee).where(inArray(s.portalWishAssignee.wishId, i.ids)) : []
  let notified = 0
  const skipped: number[] = []
  for (const r of rows) {
    const u: UpdateInput = { notify: i.notify }
    if (i.stage) u.stage = i.stage
    if (i.priority) u.priority = i.priority
    if (i.releaseId !== undefined) u.releaseId = i.releaseId
    if (i.epicId !== undefined) u.epicId = i.epicId
    if (i.addLabel) u.labels = [...(r.labels ?? []), i.addLabel]
    if (i.addAssignee) {
      const cur = assignees.filter(a => a.wishId === r.id).map(a => a.memberId)
      if (!cur.includes(i.addAssignee)) u.assigneeIds = [...cur, i.addAssignee]
    }
    try {
      const res = await updateWish(db, actor, r.id, u, now)
      if (res.notified) notified++
    }
    catch (e) {
      // Workflow (streng oder Pflichtnachricht): dieses Ticket auslassen, die anderen trotzdem ändern
      if (!(e instanceof ServiceError) || e.status !== 400 || rows.length === 1) throw e
      skipped.push(r.id)
    }
  }
  return { updated: rows.length - skipped.length, notified, skipped: skipped.length }
}

/** Reihenfolge im Backlog: Liste der Ticket-IDs in neuer Reihenfolge (die übrigen bleiben, wie sie sind) */
export async function rankTickets(db: Db, ids: readonly number[]) {
  let rank = 1
  for (const id of ids) await db.update(s.portalWish).set({ backlogRank: rank++ }).where(eq(s.portalWish.id, id))
  return { ok: true }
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
  if (t.mode === 'work' && (w.status === 'new' || w.status === 'planned') && (await loadTicketConfig(db)).rules.deploy_work) input.status = 'progress'
  await updateWish(db, actor, t.id, input, now, link)
}

/* ---------- Job: automatisch umsetzen und Regeln ---------- */

/**
 * Tickets mit verknüpften PRs abgleichen (Regeln aus der Ticket-Konfiguration):
 * - „PRs live“: Tickets mit „automatisch umsetzen“, deren PRs alle live sind → Umgesetzt (eine Nachricht), Release =
 *   dieser Deploy. Offene Pflichtpunkte „nach Deploy“ halten das Ticket in „Im Test“, bis sie abgehakt sind.
 * - „PRs gemergt“: alle PRs gemergt (oder live), Ticket In Arbeit → Im Test (keine Nachricht, Person sieht weiter In Arbeit).
 */
export async function runWishShipTick(db: Db, cfg: GithubConfig, now = new Date()) {
  const purged = await purgeStagedWishFiles(db, now)
  const tc = await loadTicketConfig(db)
  const rules = await runTicketRules(db, tc, now)
  const released = await releaseDoneTickets(db, now)
  const waiting = await db.select({ id: s.portalWish.id }).from(s.portalWish).where(inArray(s.portalWish.status, ['new', 'planned', 'progress']))
  if (!waiting.length || !cfg.repo) return { shipped: 0, tested: 0, purged, released, ...rules }
  const pulls = await db.select().from(s.portalWishPull).where(inArray(s.portalWishPull.wishId, waiting.map(w => w.id)))
  if (!pulls.length) return { shipped: 0, tested: 0, purged, released, ...rules }
  const briefs = await pullBriefs(cfg, [...new Set(pulls.map(p => p.number))], now.getTime())
  const testStage = tc.stages.find(x => x.id === 'test' && x.base === 'progress') ?? null
  let shipped = 0
  let tested = 0
  let sha: string | null | undefined
  for (const { id } of waiting) {
    const mine = pulls.filter(p => p.wishId === id).map(p => p.number)
    if (!mine.length) continue
    const states = mine.map(n => briefs.get(n)?.state ?? 'unknown')
    const [w] = await db.select().from(s.portalWish).where(eq(s.portalWish.id, id))
    if (!w || isWishClosed(w.status)) continue
    const key = wishKey(w.kind, w.seq)
    const prs = mine.map(n => `#${n}`).join(', ')
    const allLive = states.every(x => x === 'live')
    const openAfter = openRequiredFor(w.checklist ?? [], { id: 'done', base: 'done' })
    if (allLive && w.autoDone && tc.rules.live_done && !openAfter.length) {
      if (sha === undefined) sha = await currentDeploySha(db)
      const releaseId = tc.sys.release.on ? await liveReleaseFor(db, sha, now) : w.releaseId
      const done = stageOf(tc, 'done', null)
      await db.update(s.portalWish).set({ status: 'done', stage: done.id, stageChangedAt: now, statusChangedAt: now, statusChangedById: null, releaseId }).where(eq(s.portalWish.id, id))
      await db.insert(s.portalWishEntry).values([
        { wishId: id, type: 'event', internal: false, body: `Ist live · Stand ${WISH_STATUS_LABEL[w.status]} → ${WISH_STATUS_LABEL.done}`, createdAt: now },
        { wishId: id, type: 'event', internal: true, body: `PR ${prs} live, automatisch umgesetzt`, createdAt: now },
      ])
      const msg = wishNotification({ kind: w.kind, key, title: w.title, status: 'done', statusChanged: true, comment: '', publicFiles: 0, shippedNote: 'Ist live mit dem letzten Update.' })
      if (msg && w.memberId) await notifyMembers(db, [w.memberId], { ...msg, link: `/portal/feedback#${key}` }, now)
      await notifyWatchers(db, null, id, key, w.title, `PR ${prs} live: automatisch umgesetzt`, [], now)
      shipped++
      continue
    }
    // Gemergt (oder live, aber noch offene Punkte nach dem Deploy): In Arbeit → Im Test
    const allMerged = states.every(x => x === 'merged' || x === 'live')
    const cur = stageOf(tc, w.status, w.stage)
    if (testStage && tc.rules.merged_test && allMerged && w.status === 'progress' && cur.id !== testStage.id && !cur.wait) {
      await db.update(s.portalWish).set({ stage: testStage.id, stageChangedAt: now }).where(eq(s.portalWish.id, id))
      const why = allLive ? `PR ${prs} live, ${openAfter.length} Punkte nach dem Deploy offen` : `PR ${prs} gemergt, noch nicht live`
      await db.insert(s.portalWishEntry).values({ wishId: id, type: 'event', internal: true, body: `Stand ${cur.name} → ${testStage.name} (${why})`, createdAt: now })
      await notifyWatchers(db, null, id, key, w.title, `Stand → ${testStage.name} (${why})`, [], now)
      tested++
    }
  }
  return { shipped, tested, purged, released, ...rules }
}

/**
 * Erledigte Tickets im „Nächsten Deploy“, die vor dem letzten ausgerollten Stand fertig wurden, wandern in dessen
 * Release (live gegangen). So bleibt „Nächster Deploy“ das, was noch kommt.
 */
async function releaseDoneTickets(db: Db, now: Date) {
  const nextId = await nextRelease(db)
  const done = await db.select({ id: s.portalWish.id, at: s.portalWish.statusChangedAt }).from(s.portalWish)
    .where(and(eq(s.portalWish.releaseId, nextId), eq(s.portalWish.status, 'done')))
  if (!done.length) return 0
  const [run] = await db.select({ sha: s.deployRun.sha, startedAt: s.deployRun.startedAt }).from(s.deployRun).orderBy(desc(s.deployRun.startedAt)).limit(1)
  if (!run) return 0
  const ready = done.filter(d => d.at && d.at.getTime() <= run.startedAt.getTime())
  if (!ready.length) return 0
  const relId = await liveReleaseFor(db, run.sha, run.startedAt > now ? now : run.startedAt)
  await db.update(s.portalWish).set({ releaseId: relId }).where(inArray(s.portalWish.id, ready.map(d => d.id)))
  return ready.length
}

/**
 * Zeitregeln (laufen mit dem Takt von wishes:ship):
 * - „Fälligkeit“: morgen fällig und nicht erledigt → einmal Glocke an die Zuständigen (sonst an die Beobachter).
 * - Warte-Stand (Rückfrage an die Person), Fristen je Workflow:
 *   „Erinnerung“ (Regel) nach N Tagen an die Person, nach weiteren N Tagen Hinweis an die Zuständigen;
 *   „ohne Antwort schließen“ nach M Tagen in den eingestellten Stand, mit genau einer Nachricht an die Person.
 *   Eine Antwort der Person oder ein neuer Wechsel setzt das zurück.
 * - Gibt es gar keinen Warte-Stand, erinnert die Regel wie früher an eine unbeantwortete Antwort an die Person.
 */
export async function runTicketRules(db: Db, tc: TicketConfig, now = new Date()) {
  let due = 0
  let reminded = 0
  let closed = 0
  const open = await db.select().from(s.portalWish).where(inArray(s.portalWish.status, ['new', 'planned', 'progress']))
  if (!open.length) return { due, reminded, closed }
  const ids = open.map(w => w.id)
  const [assigned, watchers] = await Promise.all([
    db.select().from(s.portalWishAssignee).where(inArray(s.portalWishAssignee.wishId, ids)),
    db.select().from(s.portalWishWatcher).where(inArray(s.portalWishWatcher.wishId, ids)),
  ])
  const berlinDay = (d: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(d)
  const tomorrow = berlinDay(new Date(now.getTime() + 86400_000))
  if (tc.rules.due && tc.sys.due.on) {
    for (const w of open.filter(x => x.dueOn && x.dueOn <= tomorrow && !x.dueNotifiedAt)) {
      const key = wishKey(w.kind, w.seq)
      let to = assigned.filter(a => a.wishId === w.id).map(a => a.memberId)
      if (!to.length) to = watchers.filter(a => a.wishId === w.id).map(a => a.memberId)
      await db.update(s.portalWish).set({ dueNotifiedAt: now }).where(eq(s.portalWish.id, w.id))
      if (!to.length) continue
      await notifyMembers(db, to, {
        title: `${key} „${w.title}“: ${w.dueOn! < berlinDay(now) ? 'überfällig' : w.dueOn === berlinDay(now) ? 'heute fällig' : 'morgen fällig'}`.slice(0, 160),
        body: `Fällig am ${fmtDay(w.dueOn)}.`,
        link: `/entwickler/tickets?t=${key}`,
      }, now)
      due++
    }
  }

  const remind = async (w: (typeof open)[number], days: number) => {
    const key = wishKey(w.kind, w.seq)
    await notifyMembers(db, [w.memberId!], {
      title: `${key} „${w.title}“: Rückfrage offen`.slice(0, 160),
      body: 'Zu deinem Ticket gibt es eine Rückfrage. Antworte bitte unter Feedback & Wünsche.',
      link: `/portal/feedback#${key}`,
    }, now)
    await db.update(s.portalWish).set({ reminderStep: 1 }).where(eq(s.portalWish.id, w.id))
    await db.insert(s.portalWishEntry).values({ wishId: w.id, type: 'event', internal: true, body: `Erinnerung an die Person verschickt (Rückfrage ${days} Tage offen)`, createdAt: now })
    reminded++
  }
  const escalate = async (w: (typeof open)[number], days: number) => {
    const key = wishKey(w.kind, w.seq)
    const to = assigned.filter(a => a.wishId === w.id).map(a => a.memberId)
    if (to.length) {
      await notifyMembers(db, to, {
        title: `${key} „${w.title}“: Person antwortet nicht`.slice(0, 160),
        body: `Seit ${days} Tagen keine Antwort auf die Rückfrage. Schließen oder nachhaken?`,
        link: `/entwickler/tickets?t=${key}`,
      }, now)
    }
    await db.update(s.portalWish).set({ reminderStep: 2 }).where(eq(s.portalWish.id, w.id))
    reminded++
  }

  // Warte-Stände (Rückfrage)
  for (const w of open) {
    const st = stageOf(tc, w.status, w.stage)
    if (!st.wait || !w.memberId || w.memberReplied) continue
    const wf = workflowFor(tc, w.kind)
    const days = daysSince(w.stageChangedAt ?? w.statusChangedAt ?? w.createdAt, now)
    const step = waitDue(wf, { days, reminderStep: w.reminderStep, reminderRule: tc.rules.reminder })
    if (step === 'remind') await remind(w, days)
    else if (step === 'escalate') await escalate(w, days)
    else if (step === 'close') {
      const to = tc.stages.find(x => x.id === wf.closeTo)
      if (!to) continue
      const key = wishKey(w.kind, w.seq)
      await db.update(s.portalWish).set({ stage: to.id, status: to.base, stageChangedAt: now, statusChangedAt: now, statusChangedById: null, reminderStep: 0 }).where(eq(s.portalWish.id, w.id))
      await db.insert(s.portalWishEntry).values([
        { wishId: w.id, type: 'event', internal: false, body: `Ohne Antwort geschlossen · Stand ${WISH_STATUS_LABEL[w.status]} → ${WISH_STATUS_LABEL[to.base]}`, createdAt: now },
        { wishId: w.id, type: 'event', internal: true, body: `Stand ${st.name} → ${to.name} (Rückfrage ${days} Tage ohne Antwort, Workflow „${wf.name}“)`, createdAt: now },
      ])
      const msg = wishNotification({
        kind: w.kind, key, title: w.title, status: to.base, statusChanged: true, comment: '', publicFiles: 0,
        shippedNote: `Auf unsere Rückfrage kam ${days} Tage keine Antwort, deshalb ist das Ticket geschlossen. Ist es noch aktuell, reich es gern neu ein.`,
      })
      if (msg) await notifyMembers(db, [w.memberId], { ...msg, link: `/portal/feedback#${key}` }, now)
      await notifyWatchers(db, null, w.id, key, w.title, `Ohne Antwort geschlossen (${days} Tage) → ${to.name}`, [], now)
      closed++
    }
  }

  // Ohne Warte-Stände: wie früher, letzte Antwort an die Person unbeantwortet
  if (tc.rules.reminder && !tc.stages.some(x => x.wait)) {
    const waiting = open.filter(w => w.memberId && w.reminderStep < 2 && !w.memberReplied)
    if (waiting.length) {
      const last = await db.select({ wishId: s.portalWishEntry.wishId, authorId: s.portalWishEntry.authorId, at: s.portalWishEntry.createdAt })
        .from(s.portalWishEntry).where(and(inArray(s.portalWishEntry.wishId, waiting.map(w => w.id)), eq(s.portalWishEntry.type, 'comment'), eq(s.portalWishEntry.internal, false)))
        .orderBy(s.portalWishEntry.createdAt, s.portalWishEntry.id)
      for (const w of waiting) {
        const lastEntry = last.filter(e => e.wishId === w.id).at(-1)
        // Nur wenn die letzte öffentliche Nachricht eine Antwort an die Person war (nicht ihre eigene)
        if (!lastEntry || lastEntry.authorId === w.memberId) continue
        const days = daysSince(lastEntry.at, now)
        const every = workflowFor(tc, w.kind).remindDays || TICKET_REMINDER_DAYS
        if (w.reminderStep === 0 && days >= every) await remind(w, days)
        else if (w.reminderStep === 1 && days >= 2 * every) await escalate(w, days)
      }
    }
  }
  return { due, reminded, closed }
}
