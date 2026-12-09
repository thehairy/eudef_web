/**
 * Entwicklerportal › 05 Fehlerprotokoll (nur Superuser): das Portal sammelt seine eigenen Fehler, ohne fremden Dienst.
 * Server: Nitro-Hook „error“ (server/plugins/error-log.ts) für unbehandelte Fehler und 500er; Browser: kleines
 * Client-Plugin meldet an POST /api/errors (gedrosselt, Größe begrenzt). 400er zählen nicht.
 * Gleiche Ursache = eine Gruppe (error_group), einzelne Vorkommen (error_event) 30 Tage. Keine IP, kein Inhalt;
 * die Begrenzung ohne Anmeldung hält einen gesalzenen Hash der Adresse nur im Speicher.
 * Stände und Bereinigung: @eudef/domain/errors-log. „BUG-Ticket anlegen“ legt ein Ticket im Ticket-Board an.
 */
import { createHash, randomBytes } from 'node:crypto'
import { and, count, desc, eq, gte, inArray, isNotNull, isNull, lt, or, schema as s, sql } from '@eudef/db'
import {
  cleanMessage, countsAsError, ERROR_LIMITS, ERROR_STATES, type ErrorSource, type ErrorState, errorActions, errorGroupKey,
  expectedAfterDeploy, frameLabel, newSinceDeploy, releaseLabel, sparkBuckets, stackView, stateAfterAction,
  stateAfterOccurrence, takeSlot, topOwnFrame, truncateStack, WISH_STATUS_LABEL, wishKey,
} from '@eudef/domain'
import { z } from 'zod'
import { buildInfo } from './deploy.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { assignWish, submitWish } from './portal-wishes.ts'
import { requestRestart, serverIsStale } from './stale-server.ts'

/* ---------- Stand des Servers ---------- */

/** Deploy-Nummer je Commit, sobald 02 Deploy sie kennt (aus dem GitHub-Zwischenspeicher) */
const deployNos = new Map<string, number>()
const backfilled = new Set<string>()

/** Merkt sich die Deploy-Nummer des laufenden Stands und trägt sie einmal bei bisherigen Einträgen nach */
export async function rememberDeployNo(db: Db, sha: string | null, number: number | null | undefined) {
  if (!sha || !number) return
  deployNos.set(sha, number)
  if (backfilled.has(sha)) return
  backfilled.add(sha)
  await db.update(s.errorGroup).set({ firstDeployNo: number }).where(and(eq(s.errorGroup.firstRelease, sha), isNull(s.errorGroup.firstDeployNo)))
  await db.update(s.errorGroup).set({ lastDeployNo: number }).where(and(eq(s.errorGroup.lastRelease, sha), isNull(s.errorGroup.lastDeployNo)))
  await db.update(s.errorEvent).set({ deployNo: number }).where(and(eq(s.errorEvent.releaseSha, sha), isNull(s.errorEvent.deployNo)))
}

let deployStart: { sha: string | null, at: Date } | null = null

/** Start des laufenden Stands (erster Start laut deploy_run; ohne VERSION der Start dieses Prozesses) */
export async function currentDeployStart(db: Db): Promise<Date> {
  const info = buildInfo()
  if (deployStart && deployStart.sha === info.commit) return deployStart.at
  let at = new Date(info.startedAt)
  if (info.commit) {
    const [r] = await db.select({ startedAt: s.deployRun.startedAt }).from(s.deployRun).where(eq(s.deployRun.sha, info.commit)).limit(1)
    if (r) at = r.startedAt
    else return at // deploy-run.ts trägt ihn gleich ein; dann erneut lesen
  }
  deployStart = { sha: info.commit, at }
  return at
}

/* ---------- Erfassen ---------- */

export interface ErrorReport {
  source: ErrorSource
  /** Meldung inkl. Name („TypeError: …“) */
  message: string
  stack: string | null
  /** „POST /api/missions/:id/aar → 500“ bzw. „Browser · /portal/…“ */
  location: string
  /** nur Pfad */
  page: string | null
  /** „Firefox 146 · Windows“ */
  browser: string | null
  memberId: number | null
  /** Browser: Tab mit anderem Stand als der Server */
  staleClient?: boolean
}

const groupTimes = new Map<string, number[]>()
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')
const isDupKey = (e: unknown) => /Duplicate entry|ER_DUP_ENTRY/i.test(String((e as { message?: string, cause?: { message?: string } })?.cause?.message ?? (e as Error)?.message ?? ''))

/** Ein Vorkommen festhalten: Gruppe anlegen oder fortschreiben, Stand nach den Regeln, Einzeleintrag gedrosselt */
export async function recordError(db: Db, r: ErrorReport, now = new Date()) {
  const release = buildInfo().commit
  const deployNo = release ? deployNos.get(release) ?? null : null
  const keyHash = sha256(errorGroupKey(r))
  const title = cleanMessage(r.message)
  const file = frameLabel(topOwnFrame(r.stack))
  const stack = r.stack ? truncateStack(r.stack) : null
  // Serverfehler, während schon ein neues Paket auf der Platte liegt: erwartet, und Passenger neu starten lassen
  const staleServer = r.source === 'server' && await serverIsStale()
  if (staleServer) void requestRestart()
  const expected = expectedAfterDeploy({ message: r.message, staleClient: r.staleClient, staleServer, deployStartedAt: await currentDeployStart(db) }, now)
  const facts = { expected, release }
  const latest = { title, location: r.location.slice(0, 255), file, stack, page: r.page, lastSeenAt: now, lastRelease: release, lastDeployNo: deployNo }

  const find = () => db.select({ id: s.errorGroup.id, state: s.errorGroup.state, fixedRelease: s.errorGroup.fixedRelease, wishId: s.errorGroup.wishId })
    .from(s.errorGroup).where(eq(s.errorGroup.keyHash, keyHash)).limit(1).then(rows => rows[0] ?? null)
  let g = await find()
  let groupId: number
  if (!g) {
    try {
      const [res] = await db.insert(s.errorGroup).values({
        keyHash, source: r.source, ...latest, firstSeenAt: now, count: 1, people: 0, state: stateAfterOccurrence(null, facts).state,
        stateChangedAt: now, firstRelease: release, firstDeployNo: deployNo,
      })
      groupId = res.insertId
    }
    catch (e) {
      if (!isDupKey(e)) throw e
      g = await find()
      if (!g) throw e
    }
  }
  if (g) {
    groupId = g.id
    const next = stateAfterOccurrence({ state: g.state, fixedRelease: g.fixedRelease, hasTicket: !!g.wishId }, facts)
    await db.update(s.errorGroup).set({
      ...latest,
      count: sql`${s.errorGroup.count} + 1`,
      ...(next.state !== g.state ? { state: next.state, stateChangedAt: now, stateChangedById: null } : {}),
    }).where(eq(s.errorGroup.id, g.id))
  }

  // Fehlerflut: je Gruppe nur so viele Einzeleinträge je Minute, der Zähler oben läuft weiter
  if (groupTimes.size > 5000) groupTimes.clear()
  const times = groupTimes.get(keyHash) ?? []
  groupTimes.set(keyHash, times)
  if (!takeSlot(times, now.getTime(), ERROR_LIMITS.eventsPerGroupMinute)) return { groupId: groupId!, stored: false }
  let newPerson = false
  if (r.memberId) {
    const [seen] = await db.select({ id: s.errorEvent.id }).from(s.errorEvent)
      .where(and(eq(s.errorEvent.groupId, groupId!), eq(s.errorEvent.memberId, r.memberId))).limit(1)
    newPerson = !seen
  }
  await db.insert(s.errorEvent).values({
    groupId: groupId!, at: now, memberId: r.memberId, page: r.page, browser: r.browser?.slice(0, 64) ?? null, releaseSha: release, deployNo,
  })
  if (newPerson) await db.update(s.errorGroup).set({ people: sql`${s.errorGroup.people} + 1` }).where(eq(s.errorGroup.id, groupId!))
  return { groupId: groupId!, stored: true }
}

/* ---------- Browser: Begrenzung ---------- */

export const BrowserReport = z.object({
  name: z.string().max(100).optional(),
  message: z.string().max(2000),
  stack: z.string().max(ERROR_LIMITS.stackChars * 2).optional(),
  page: z.string().max(2000).optional(),
  /** Build des Tabs (Nuxt buildId); anders als der Server = alter Tab */
  buildId: z.string().max(100).optional(),
  statusCode: z.number().int().optional(),
})
export type BrowserReport = z.infer<typeof BrowserReport>

const SALT = randomBytes(16).toString('hex')
/** Adresse nur gesalzen gehasht und nur im Speicher, für die Begrenzung ohne Anmeldung */
export const limiterKeyOfIp = (ip: string) => `a:${createHash('sha256').update(`${SALT}:${ip}`).digest('hex').slice(0, 24)}`

const windows = new Map<string, number[]>()
const anonymousAll: number[] = []
const recent = new Map<string, number>()

/** Darf diese Meldung rein? `key` = Sitzung (angemeldet) oder Hash der Adresse; gleiche Meldung binnen Sekunden nur einmal */
export function admitBrowserReport(key: string, anonymous: boolean, signature: string, now = Date.now()): 'ok' | 'limited' | 'duplicate' {
  if (windows.size > 10_000) windows.clear()
  if (recent.size > 10_000) recent.clear()
  const sig = `${key}|${signature}`
  const last = recent.get(sig)
  if (last && now - last < ERROR_LIMITS.dedupeMs) return 'duplicate'
  if (anonymous && !takeSlot(anonymousAll, now, ERROR_LIMITS.perMinuteAnonymousTotal)) return 'limited'
  const times = windows.get(key) ?? []
  windows.set(key, times)
  if (!takeSlot(times, now, anonymous ? ERROR_LIMITS.perMinuteAnonymous : ERROR_LIMITS.perMinuteMember)) return 'limited'
  recent.set(sig, now)
  return 'ok'
}

/* ---------- Pflege ---------- */

/** „Nach Deploy erwartet“ ohne neues Vorkommen seit 2 h schließt sich (wird behoben, im Stand des letzten Vorkommens) */
export async function closeExpectedGroups(db: Db, now = new Date()) {
  const before = new Date(now.getTime() - ERROR_LIMITS.expectedCloseMs)
  const [r] = await db.update(s.errorGroup).set({ state: 'fixed', stateChangedAt: now, stateChangedById: null, fixedRelease: sql`${s.errorGroup.lastRelease}` })
    .where(and(eq(s.errorGroup.state, 'expected'), lt(s.errorGroup.lastSeenAt, before)))
  return r.affectedRows
}

/** Einzelne Vorkommen nach 30 Tagen löschen (Tagesjob), Gruppen bleiben */
export async function pruneErrorEvents(db: Db, now = new Date()) {
  const before = new Date(now.getTime() - ERROR_LIMITS.keepDays * 86400_000)
  const [r] = await db.delete(s.errorEvent).where(lt(s.errorEvent.at, before))
  const closed = await closeExpectedGroups(db, now)
  return { events: r.affectedRows, closed }
}

/* ---------- Lesen ---------- */

const COUNTED = ERROR_STATES.filter(countsAsError)

/** Kennzahlen für Seite, Übersicht und Seitenleiste */
export async function loadErrorSummary(db: Db, now = new Date()) {
  await closeExpectedGroups(db, now)
  const since = new Date(now.getTime() - 24 * 3600_000)
  const start = await currentDeployStart(db)
  const [[ev], [open], [fresh], [ppl]] = await Promise.all([
    db.select({ n: count() }).from(s.errorEvent).innerJoin(s.errorGroup, eq(s.errorGroup.id, s.errorEvent.groupId))
      .where(and(gte(s.errorEvent.at, since), inArray(s.errorGroup.state, COUNTED))),
    db.select({ n: count() }).from(s.errorGroup).where(eq(s.errorGroup.state, 'open')),
    db.select({ n: count() }).from(s.errorGroup).where(and(eq(s.errorGroup.state, 'open'), gte(s.errorGroup.firstSeenAt, start))),
    db.select({ n: sql<number>`COUNT(DISTINCT ${s.errorEvent.memberId})`.mapWith(Number) }).from(s.errorEvent)
      .innerJoin(s.errorGroup, eq(s.errorGroup.id, s.errorEvent.groupId))
      .where(and(gte(s.errorEvent.at, since), inArray(s.errorGroup.state, COUNTED), isNotNull(s.errorEvent.memberId))),
  ])
  const info = buildInfo()
  return {
    events24h: ev?.n ?? 0,
    open: open?.n ?? 0,
    fresh: fresh?.n ?? 0,
    people24h: ppl?.n ?? 0,
    live: { number: info.commit ? deployNos.get(info.commit) ?? null : null, short: info.commit?.slice(0, 7) ?? null, since: start.toISOString() },
  }
}

/** Neueste offene Gruppe seit dem laufenden Stand (für „Braucht Aufmerksamkeit“) */
export async function loadFreshErrors(db: Db, limit = 3) {
  const start = await currentDeployStart(db)
  return db.select({ id: s.errorGroup.id, title: s.errorGroup.title, file: s.errorGroup.file, location: s.errorGroup.location, count: s.errorGroup.count, people: s.errorGroup.people })
    .from(s.errorGroup).where(and(eq(s.errorGroup.state, 'open'), gte(s.errorGroup.firstSeenAt, start)))
    .orderBy(desc(s.errorGroup.lastSeenAt)).limit(limit)
}

async function ticketsOf(db: Db, wishIds: number[]) {
  const ids = [...new Set(wishIds)]
  const rows = ids.length
    ? await db.select({ id: s.portalWish.id, kind: s.portalWish.kind, seq: s.portalWish.seq, status: s.portalWish.status }).from(s.portalWish).where(inArray(s.portalWish.id, ids))
    : []
  return new Map(rows.map(r => [r.id, { key: wishKey(r.kind, r.seq), status: r.status, statusLabel: WISH_STATUS_LABEL[r.status] }]))
}

/** Liste der Gruppen: alle offenen, erwarteten und mit Ticket, sonst die der letzten 30 Tage; mit Stundenbalken */
export async function loadErrorList(db: Db, now = new Date()) {
  const summary = await loadErrorSummary(db, now)
  const recentSince = new Date(now.getTime() - ERROR_LIMITS.keepDays * 86400_000)
  const groups = await db.select({
    id: s.errorGroup.id, source: s.errorGroup.source, title: s.errorGroup.title, location: s.errorGroup.location, file: s.errorGroup.file,
    page: s.errorGroup.page, state: s.errorGroup.state, count: s.errorGroup.count, people: s.errorGroup.people, firstSeenAt: s.errorGroup.firstSeenAt,
    lastSeenAt: s.errorGroup.lastSeenAt, wishId: s.errorGroup.wishId, firstRelease: s.errorGroup.firstRelease, firstDeployNo: s.errorGroup.firstDeployNo,
  }).from(s.errorGroup)
    .where(or(inArray(s.errorGroup.state, ['open', 'expected', 'ticket']), gte(s.errorGroup.lastSeenAt, recentSince)))
    .orderBy(desc(s.errorGroup.lastSeenAt)).limit(500)
  const ids = groups.map(g => g.id)
  const since = new Date(now.getTime() - ERROR_LIMITS.sparkHours * 3600_000)
  const age = sql<number>`FLOOR(TIMESTAMPDIFF(SECOND, ${s.errorEvent.at}, ${now}) / 3600)`.mapWith(Number).as('age')
  const [hours, tickets] = await Promise.all([
    ids.length
      ? db.select({ groupId: s.errorEvent.groupId, age, n: count() }).from(s.errorEvent)
          .where(and(inArray(s.errorEvent.groupId, ids), gte(s.errorEvent.at, since))).groupBy(s.errorEvent.groupId, sql`age`)
      : Promise.resolve([]),
    ticketsOf(db, groups.map(g => g.wishId).filter((x): x is number => x != null)),
  ])
  const byGroup = new Map<number, [number, number][]>()
  for (const h of hours) byGroup.set(h.groupId, [...byGroup.get(h.groupId) ?? [], [h.age, h.n]])
  const start = new Date(summary.live.since)
  return {
    stats: { events24h: summary.events24h, open: summary.open, fresh: summary.fresh, people24h: summary.people24h },
    live: summary.live,
    groups: groups.map((g) => {
      const spark = sparkBuckets(byGroup.get(g.id) ?? [])
      return {
        id: g.id,
        source: g.source,
        title: g.title,
        location: g.location,
        file: g.file,
        page: g.page,
        state: g.state,
        ticket: g.wishId ? tickets.get(g.wishId) ?? null : null,
        count: g.count,
        count24h: spark.reduce((a, n) => a + n, 0),
        people: g.people,
        firstSeenAt: g.firstSeenAt.toISOString(),
        lastSeenAt: g.lastSeenAt.toISOString(),
        spark,
        fresh: g.state === 'open' && newSinceDeploy(g.firstSeenAt, start),
        firstRelease: releaseLabel(g.firstRelease, g.firstDeployNo),
      }
    }),
  }
}
export type ErrorList = Awaited<ReturnType<typeof loadErrorList>>
export type ErrorListGroup = ErrorList['groups'][number]

/** Drawer: Stacktrace (eigene Zeilen markiert), letzte Vorkommen ohne Personen, Browser, Seiten, Stand */
export async function loadErrorGroup(db: Db, id: number) {
  const [g] = await db.select().from(s.errorGroup).where(eq(s.errorGroup.id, id))
  if (!g) throw new ServiceError('Fehlergruppe nicht gefunden.', 404)
  const [events, browsers, pages, by, tickets] = await Promise.all([
    db.select({ at: s.errorEvent.at, page: s.errorEvent.page, browser: s.errorEvent.browser, releaseSha: s.errorEvent.releaseSha, deployNo: s.errorEvent.deployNo })
      .from(s.errorEvent).where(eq(s.errorEvent.groupId, id)).orderBy(desc(s.errorEvent.at), desc(s.errorEvent.id)).limit(20),
    db.select({ browser: s.errorEvent.browser, n: count() }).from(s.errorEvent).where(eq(s.errorEvent.groupId, id))
      .groupBy(s.errorEvent.browser).orderBy(desc(count())).limit(6),
    db.select({ page: s.errorEvent.page, n: count() }).from(s.errorEvent).where(and(eq(s.errorEvent.groupId, id), isNotNull(s.errorEvent.page)))
      .groupBy(s.errorEvent.page).orderBy(desc(count())).limit(5),
    g.stateChangedById
      ? db.select({ callsign: s.member.callsign }).from(s.member).where(eq(s.member.id, g.stateChangedById)).then(r => r[0]?.callsign ?? null)
      : Promise.resolve(null),
    ticketsOf(db, g.wishId ? [g.wishId] : []),
  ])
  const ticket = g.wishId ? tickets.get(g.wishId) ?? null : null
  return {
    id: g.id,
    source: g.source,
    title: g.title,
    location: g.location,
    file: g.file,
    page: g.page,
    state: g.state,
    stateChangedAt: g.stateChangedAt?.toISOString() ?? null,
    stateChangedBy: by,
    ticket,
    sinceTicket: g.countAtTicket != null ? Math.max(0, g.count - g.countAtTicket) : null,
    count: g.count,
    people: g.people,
    firstSeenAt: g.firstSeenAt.toISOString(),
    lastSeenAt: g.lastSeenAt.toISOString(),
    firstRelease: releaseLabel(g.firstRelease, g.firstDeployNo),
    lastRelease: releaseLabel(g.lastRelease, g.lastDeployNo),
    stack: stackView(g.stack),
    stackRaw: g.stack,
    browsers: browsers.map(b => ({ browser: b.browser ?? 'unbekannt', n: b.n })),
    pages: pages.map(p => ({ page: p.page!, n: p.n })),
    occurrences: events.map(e => ({ at: e.at.toISOString(), page: e.page, browser: e.browser, release: releaseLabel(e.releaseSha, e.deployNo) })),
    actions: errorActions(g.state, !!ticket),
  }
}
export type ErrorGroupDetail = Awaited<ReturnType<typeof loadErrorGroup>>

/* ---------- Aktionen ---------- */

export const ErrorActionInput = z.discriminatedUnion('op', [
  z.object({ op: z.enum(['ignore', 'unignore', 'fixed', 'reopen']) }),
  /** BUG-Ticket im Ticket-Board anlegen, vorausgefüllt (bearbeitbar) */
  z.object({
    op: z.literal('ticket'),
    title: z.string().trim().min(3, 'Bitte einen kurzen Titel angeben (mind. 3 Zeichen).').max(160),
    body: z.string().trim().min(1).max(5000),
    priority: z.enum(['low', 'mid', 'high', 'crit']).default('mid'),
    assignToMe: z.boolean().default(true),
  }),
])
export type ErrorActionInput = z.input<typeof ErrorActionInput>

export async function errorGroupAction(db: Db, actor: Actor, id: number, raw: ErrorActionInput, now = new Date()) {
  const a = ErrorActionInput.parse(raw)
  const [g] = await db.select({ id: s.errorGroup.id, state: s.errorGroup.state, wishId: s.errorGroup.wishId, count: s.errorGroup.count })
    .from(s.errorGroup).where(eq(s.errorGroup.id, id))
  if (!g) throw new ServiceError('Fehlergruppe nicht gefunden.', 404)
  const audit = (action: string, data: Record<string, unknown>) =>
    db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'error_group', entityId: String(id), data })

  if (a.op === 'ticket') {
    if (g.wishId) throw new ServiceError('Zu dieser Gruppe gibt es schon ein Ticket.', 409)
    const wish = await submitWish(db, actor, { kind: 'bug', title: a.title, body: a.body, page: '', fileIds: [] }, now, { fromSystem: true })
    await db.update(s.portalWish).set({ priority: a.priority }).where(eq(s.portalWish.id, wish.id))
    await assignWish(db, wish.id, a.assignToMe ? [actor.id] : [], now)
    await db.insert(s.portalWishEntry).values({ wishId: wish.id, authorId: actor.id, type: 'event', internal: true, body: `Aus dem Fehlerprotokoll angelegt (Fehlergruppe #${id}, ${g.count}×)`, createdAt: now })
    const state: ErrorState = 'ticket'
    await db.update(s.errorGroup).set({ wishId: wish.id, countAtTicket: g.count, state, stateChangedAt: now, stateChangedById: actor.id }).where(eq(s.errorGroup.id, id))
    await audit('errors.ticket', { key: wish.key })
    return { state, ticket: wish.key }
  }

  const next = stateAfterAction(g.state, a.op, !!g.wishId)
  if (!next) throw new ServiceError('Das geht in diesem Stand nicht.', 409)
  await db.update(s.errorGroup).set({
    state: next,
    stateChangedAt: now,
    stateChangedById: actor.id,
    // Behoben gilt für den laufenden Stand: kommt der Fehler nach dem nächsten Deploy wieder, geht die Gruppe auf
    ...(a.op === 'fixed' ? { fixedRelease: buildInfo().commit } : {}),
  }).where(eq(s.errorGroup.id, id))
  await audit(`errors.${a.op}`, { from: g.state, to: next })
  return { state: next, ticket: null }
}
