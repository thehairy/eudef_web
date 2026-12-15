/**
 * Punkteshop, Paket 2: Credits-Konten. Einstellungen mit Regelständen, Konten eröffnen, Buchen (Journal + Kontostand in
 * einer Transaktion), Vormerkungen, Kontoauszug, manuelle Buchung und die nächtliche Prüfung des Zwischenspeichers.
 * Die Quellen (Einsätze, Beförderung, Strafe E10, Slot-Pfand) stehen in credits-sources.ts. Regeln: @eudef/domain credits.ts.
 */
import { and, asc, desc, eq, inArray, isNull, schema as s, sql } from '@eudef/db'
import {
  availableCredits, creditAccountEligible, type CreditsConfig, creditsConfigError, type CreditSource, type CreditsSettings,
  CREDIT_LIMITS, CREDITS_SETTING, DEPOSIT_HOLD, DEPOSIT_SETTING, formatCredits, normalizeCreditsConfig, normalizeCreditsSettings, normalizeDepositSettings, TAKEOVER_RANK_DEFAULT,
} from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import { type Db, loadRanks } from './people.ts'

/* ------------------------------------------------------------------ Einstellungen */

export async function loadCreditsSettings(db: Db): Promise<CreditsSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, CREDITS_SETTING)).limit(1)
  return normalizeCreditsSettings(row?.value)
}

export interface CreditsSettingsPatch {
  enabled?: boolean
  currency?: string
  minRankId?: number | null
  slotHoldDays?: number
  config?: CreditsConfig
}

/**
 * Speichern. Geänderte Regeln legen einen neuen Stand an (credit_config), mit dem ab jetzt abgerechnete Einsätze rechnen.
 * Beim ersten Einschalten beginnt die Zählung (since); nichts wird rückwirkend gutgeschrieben.
 */
export async function saveCreditsSettings(db: Db, actor: Actor, patch: CreditsSettingsPatch, now = new Date()): Promise<CreditsSettings> {
  const before = await loadCreditsSettings(db)
  const config = patch.config ? normalizeCreditsConfig(patch.config) : before.config
  const err = creditsConfigError(config)
  if (err) throw new ServiceError(err, 400)
  if (patch.minRankId != null) {
    const ranks = await loadRanks(db)
    if (!ranks.byId.has(patch.minRankId)) throw new ServiceError('Diesen Rang gibt es nicht mehr.', 400)
  }
  const changed = JSON.stringify(config) !== JSON.stringify(before.config) || before.rev === 0
  let rev = before.rev
  if (changed) {
    const [max] = await db.select({ rev: sql<number>`COALESCE(MAX(${s.creditConfig.rev}), 0)`.mapWith(Number) }).from(s.creditConfig)
    rev = (max?.rev ?? 0) + 1
    await db.insert(s.creditConfig).values({ rev, value: config, createdById: actor.id, createdAt: now })
  }
  const enabled = patch.enabled ?? before.enabled
  const next: CreditsSettings = normalizeCreditsSettings({
    ...before,
    enabled,
    since: enabled && !before.since ? now.toISOString() : before.since,
    currency: patch.currency ?? before.currency,
    minRankId: patch.minRankId === undefined ? before.minRankId : patch.minRankId,
    slotHoldDays: patch.slotHoldDays ?? before.slotHoldDays,
    rev,
    config,
  })
  await db.insert(s.setting).values({ key: CREDITS_SETTING, value: next, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } })
  await db.insert(s.auditLog).values({
    actorId: actor.id, action: 'credits.settings', entity: 'setting', entityId: CREDITS_SETTING,
    data: { enabled: next.enabled, rev, configChanged: changed, currency: next.currency, minRankId: next.minRankId, slotHoldDays: next.slotHoldDays },
  })
  return next
}

/** Regeln eines Stands (für die Abrechnung eines Einsatzes); unbekannter Stand = aktuelle Regeln */
export async function configsOf(db: Db, revs: readonly number[], fallback: CreditsConfig): Promise<Map<number, CreditsConfig>> {
  const list = [...new Set(revs)].filter(r => r > 0)
  const out = new Map<number, CreditsConfig>()
  if (list.length) {
    const rows = await db.select({ rev: s.creditConfig.rev, value: s.creditConfig.value }).from(s.creditConfig).where(inArray(s.creditConfig.rev, list))
    for (const r of rows) out.set(r.rev, normalizeCreditsConfig(r.value))
  }
  for (const r of list) if (!out.has(r)) out.set(r, fallback)
  return out
}

/* ------------------------------------------------------------------ Konten */

/** Rangfolge-Schlüssel des Mindestrangs; Standard „Jäger“, fehlt der Rang, haben alle mit Rang ein Konto */
export async function minRankKey(db: Db, settings: CreditsSettings): Promise<number | null> {
  const ranks = await loadRanks(db)
  const r = settings.minRankId ? ranks.byId.get(settings.minRankId) : ranks.list.find(x => x.name === TAKEOVER_RANK_DEFAULT)
  return r?.key ?? null
}

async function eligibleMembers(db: Db, settings: CreditsSettings, memberIds?: readonly number[]): Promise<number[]> {
  const [ranks, minKey] = await Promise.all([loadRanks(db), minRankKey(db, settings)])
  const rows = await db.select({ id: s.member.id, kind: s.member.kind, rankId: s.member.rankId, dischargedOn: s.member.dischargedOn })
    .from(s.member).where(memberIds ? inArray(s.member.id, memberIds.length ? [...memberIds] : [0]) : undefined)
  return rows.filter(m => creditAccountEligible({
    kind: m.kind, discharged: !!m.dischargedOn, rankKey: m.rankId ? ranks.byId.get(m.rankId)?.key ?? null : null,
  }, minKey)).map(m => m.id)
}

/** Konten eröffnen für alle, die den Mindestrang erreicht haben (Minutenjob, solange Credits an sind) */
export async function openAccounts(db: Db, now = new Date(), memberIds?: readonly number[]): Promise<number> {
  const settings = await loadCreditsSettings(db)
  if (!settings.enabled) return 0
  const want = await eligibleMembers(db, settings, memberIds)
  if (!want.length) return 0
  const have = new Set((await db.select({ id: s.creditBalance.memberId }).from(s.creditBalance).where(inArray(s.creditBalance.memberId, want))).map(r => r.id))
  const fresh = want.filter(id => !have.has(id))
  if (fresh.length) await db.insert(s.creditBalance).ignore().values(fresh.map(memberId => ({ memberId, openedAt: now, updatedAt: now })))
  return fresh.length
}

/** Hat die Person ein Konto? Erreicht sie gerade den Mindestrang, wird es jetzt eröffnet. */
export async function ensureAccount(db: Db, memberId: number, now = new Date()): Promise<boolean> {
  const [row] = await db.select({ id: s.creditBalance.memberId }).from(s.creditBalance).where(eq(s.creditBalance.memberId, memberId)).limit(1)
  if (row) return true
  return (await openAccounts(db, now, [memberId])) > 0
}

/* ------------------------------------------------------------------ Buchen und Vormerken */

export interface BookInput {
  memberId: number
  amount: number
  source: CreditSource
  ref?: string
  operationId?: number | null
  note?: string
  reason?: string
  byId?: number | null
  /** Einmal-Buchung: gibt es den Schlüssel schon, passiert nichts */
  dedupeKey?: string
}

/**
 * Eine Buchung: Journal und Kontostand in derselben Transaktion. Rutscht das Konto dadurch ins Minus, kommt eine
 * Glocken-Nachricht (höchstens eine am Tag). Rückgabe: ID der Buchung, null bei 0 oder schon vorhandenem Schlüssel.
 */
export async function book(db: Db, e: BookInput, now = new Date()): Promise<number | null> {
  const amount = Math.trunc(e.amount)
  if (!amount) return null
  const res = await db.transaction(async (tx) => {
    const [ins] = await tx.insert(s.creditEntry).ignore().values({
      memberId: e.memberId, amount, source: e.source, ref: e.ref ?? '', operationId: e.operationId ?? null,
      note: (e.note ?? '').slice(0, 255), reason: (e.reason ?? '').slice(0, 512), byId: e.byId ?? null, dedupeKey: e.dedupeKey ?? null, createdAt: now,
    })
    const info = ins as unknown as { affectedRows: number, insertId: number }
    if (!info.affectedRows) return null
    const [before] = await tx.select({ balance: s.creditBalance.balance }).from(s.creditBalance).where(eq(s.creditBalance.memberId, e.memberId)).for('update')
    await tx.insert(s.creditBalance).values({ memberId: e.memberId, balance: amount, openedAt: now, updatedAt: now })
      .onDuplicateKeyUpdate({ set: { balance: sql`${s.creditBalance.balance} + ${amount}`, updatedAt: now } })
    return { id: info.insertId, before: before?.balance ?? 0 }
  })
  if (res && res.before >= 0 && res.before + amount < 0) {
    const st = await loadCreditsSettings(db)
    await notifyMembers(db, [e.memberId], {
      title: `${st.currency}: Konto im Minus`,
      body: `Dein Kontostand ist ${formatCredits(res.before + amount)} ${st.currency}. Solange er unter 0 liegt, kannst du nichts kaufen oder verschenken, und Abos pausieren.`,
      link: '/portal/bibliothek?reiter=konto',
      dedupeKey: `credits-minus:${e.memberId}:${now.toISOString().slice(0, 10)}`,
    }, now)
  }
  return res?.id ?? null
}

async function adjustHeld(db: Db, memberId: number, delta: number, now: Date) {
  if (!delta) return
  await db.insert(s.creditBalance).values({ memberId, held: delta, openedAt: now, updatedAt: now })
    .onDuplicateKeyUpdate({ set: { held: sql`${s.creditBalance.held} + ${delta}`, updatedAt: now } })
}

/**
 * Offene Vormerkung anlegen; gibt es sie schon (auch erledigt), bleibt sie, wie sie ist. Mit `reopen` wird eine
 * freigegebene wieder geöffnet (Slot-Pfand: erneut eingeslottet), eine abgebuchte nie. true = neu angelegt oder geöffnet.
 */
export async function placeHold(db: Db, h: { memberId: number, kind: string, ref: string, amount: number, note: string }, now = new Date(), opts: { reopen?: boolean } = {}): Promise<boolean> {
  if (h.amount <= 0) return false
  return db.transaction(async (tx) => {
    const [ins] = await tx.insert(s.creditHold).ignore().values({ ...h, note: h.note.slice(0, 255), status: 'open', createdAt: now })
    if (!(ins as unknown as { affectedRows: number }).affectedRows) {
      if (!opts.reopen) return false
      const [up] = await tx.update(s.creditHold).set({ status: 'open', amount: h.amount, note: h.note.slice(0, 255), createdAt: now, resolvedAt: null, entryId: null })
        .where(and(eq(s.creditHold.memberId, h.memberId), eq(s.creditHold.kind, h.kind), eq(s.creditHold.ref, h.ref), eq(s.creditHold.status, 'released')))
      if (!(up as unknown as { affectedRows: number }).affectedRows) return false
    }
    await adjustHeld(tx, h.memberId, h.amount, now)
    return true
  })
}

/** Offene Vormerkung freigeben (zurück ins verfügbare Guthaben). true = es gab eine. */
export async function releaseHold(db: Db, memberId: number, kind: string, ref: string, now = new Date()): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [h] = await tx.select().from(s.creditHold)
      .where(and(eq(s.creditHold.memberId, memberId), eq(s.creditHold.kind, kind), eq(s.creditHold.ref, ref), eq(s.creditHold.status, 'open'))).for('update')
    if (!h) return false
    await tx.update(s.creditHold).set({ status: 'released', resolvedAt: now }).where(eq(s.creditHold.id, h.id))
    await adjustHeld(tx, memberId, -h.amount, now)
    return true
  })
}

/**
 * Vormerkung abbuchen: aus „vorgemerkt“ wird eine Buchung, auch ins Minus. Gibt es keine offene Vormerkung (schon
 * freigegeben oder nie angelegt), wird `fallback` gebucht und als abgebucht vermerkt. Doppelt bucht nichts (Schlüssel).
 */
export async function chargeHold(db: Db, c: { memberId: number, kind: string, ref: string, source: CreditSource, note: string, operationId?: number | null, fallback: number }, now = new Date()): Promise<number | null> {
  const [h] = await db.select().from(s.creditHold).where(and(eq(s.creditHold.memberId, c.memberId), eq(s.creditHold.kind, c.kind), eq(s.creditHold.ref, c.ref)))
  if (h?.status === 'charged') return null
  const amount = h?.status === 'open' ? h.amount : c.fallback
  if (amount <= 0) {
    if (h?.status === 'open') await releaseHold(db, c.memberId, c.kind, c.ref, now)
    return null
  }
  const entryId = await book(db, { memberId: c.memberId, amount: -amount, source: c.source, ref: c.ref, operationId: c.operationId ?? null, note: c.note, dedupeKey: `hold:${c.kind}:${c.ref}:${c.memberId}` }, now)
  await db.transaction(async (tx) => {
    if (h?.status === 'open') {
      await tx.update(s.creditHold).set({ status: 'charged', resolvedAt: now, entryId }).where(eq(s.creditHold.id, h.id))
      await adjustHeld(tx, c.memberId, -h.amount, now)
    }
    else if (h) {
      await tx.update(s.creditHold).set({ status: 'charged', amount, resolvedAt: now, entryId }).where(eq(s.creditHold.id, h.id))
    }
    else {
      await tx.insert(s.creditHold).ignore().values({ memberId: c.memberId, kind: c.kind, ref: c.ref, amount, note: c.note.slice(0, 255), status: 'charged', entryId, createdAt: now, resolvedAt: now })
    }
  })
  return entryId
}

/* ------------------------------------------------------------------ Anzeige */

export interface CreditsSummary {
  currency: string
  enabled: boolean
  account: boolean
  balance: number
  held: number
  available: number
  /** Reiter „Festgeld“ zeigen: Festgeld ist an, oder die Person hat schon welches angelegt */
  deposits: boolean
}

/** Kontostand für die Kopfleiste */
export async function creditsSummary(db: Db, memberId: number): Promise<CreditsSummary> {
  const [st, [b], [dep], [mine]] = await Promise.all([
    loadCreditsSettings(db),
    db.select({ balance: s.creditBalance.balance, held: s.creditBalance.held }).from(s.creditBalance).where(eq(s.creditBalance.memberId, memberId)).limit(1),
    db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, DEPOSIT_SETTING)).limit(1),
    db.select({ id: s.creditDeposit.id }).from(s.creditDeposit).where(eq(s.creditDeposit.memberId, memberId)).limit(1),
  ])
  const balance = b?.balance ?? 0
  const held = b?.held ?? 0
  const deposits = (st.enabled && normalizeDepositSettings(dep?.value).enabled) || !!mine
  return { currency: st.currency, enabled: st.enabled, account: !!b, balance, held, available: availableCredits(balance, held), deposits }
}

const PAGE = 50

/**
 * Kontoauszug: Buchungen (neueste zuerst, 50 je Seite, optional nach Quelle) und offene Vormerkungen. Festgeld steht
 * nicht bei den Vormerkungen, sondern als eigene Summe (`deposit`) und als Zeilen „Festgeld angelegt“ zwischen den
 * Buchungen derselben Seite (`starts`, keine Buchung: der Kontostand ändert sich beim Anlegen nicht).
 */
export async function creditsStatement(db: Db, memberId: number, q: { page?: number, source?: string } = {}) {
  const page = Math.max(1, Math.trunc(q.page ?? 1))
  const where = and(eq(s.creditEntry.memberId, memberId), q.source ? eq(s.creditEntry.source, q.source) : undefined)
  const [summary, entries, [count], allHolds, sources, deposits] = await Promise.all([
    creditsSummary(db, memberId),
    db.select({
      id: s.creditEntry.id, amount: s.creditEntry.amount, source: s.creditEntry.source, ref: s.creditEntry.ref, note: s.creditEntry.note,
      reason: s.creditEntry.reason, operationId: s.creditEntry.operationId, title: s.operation.title, by: s.member.callsign, at: s.creditEntry.createdAt,
    }).from(s.creditEntry)
      .leftJoin(s.operation, eq(s.operation.id, s.creditEntry.operationId))
      .leftJoin(s.member, eq(s.member.id, s.creditEntry.byId))
      .where(where).orderBy(desc(s.creditEntry.createdAt), desc(s.creditEntry.id)).limit(PAGE).offset((page - 1) * PAGE),
    db.select({ n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.creditEntry).where(where),
    db.select({ id: s.creditHold.id, kind: s.creditHold.kind, ref: s.creditHold.ref, amount: s.creditHold.amount, note: s.creditHold.note, at: s.creditHold.createdAt })
      .from(s.creditHold).where(and(eq(s.creditHold.memberId, memberId), eq(s.creditHold.status, 'open'))).orderBy(asc(s.creditHold.createdAt)),
    db.selectDistinct({ source: s.creditEntry.source }).from(s.creditEntry).where(eq(s.creditEntry.memberId, memberId)),
    db.select({
      id: s.creditDeposit.id, amount: s.creditDeposit.amount, days: s.creditDeposit.days, rateBp: s.creditDeposit.rateBp, dueOn: s.creditDeposit.dueOn, at: s.creditDeposit.createdAt,
    }).from(s.creditDeposit).where(eq(s.creditDeposit.memberId, memberId)).orderBy(desc(s.creditDeposit.createdAt)),
  ])
  const holds = allHolds.filter(h => h.kind !== DEPOSIT_HOLD)
  const depositHolds = allHolds.filter(h => h.kind === DEPOSIT_HOLD)
  const deposit = depositHolds.reduce((a, h) => a + h.amount, 0)
  const total = count?.n ?? 0
  // Zeilen „Festgeld angelegt“ im Zeitraum dieser Seite (erste Seite nach oben offen, letzte nach unten)
  const last = page * PAGE >= total
  const newest = page > 1 ? entries[0]?.at : undefined
  const oldest = last ? undefined : entries[entries.length - 1]?.at
  const starts = !q.source || q.source === 'deposit'
    ? deposits.filter(d => (!newest || d.at <= newest) && (!oldest || d.at >= oldest)).map(d => ({ ...d, pct: d.rateBp / 100 }))
    : []
  const list = sources.map(x => x.source)
  if (deposits.length && !list.includes('deposit')) list.push('deposit')
  return { summary, entries, total, page, pageSize: PAGE, holds, deposit, depositOpen: depositHolds.length, depositCount: deposits.length, starts, sources: list }
}

/* ------------------------------------------------------------------ Verwaltung (Superuser) */

/** Konten mit Stand, für Adminpanel › Shop › Credits */
export async function creditAccounts(db: Db, q: { q?: string } = {}) {
  const term = q.q?.trim()
  const rows = await db.select({
    memberId: s.creditBalance.memberId, callsign: s.member.callsign, balance: s.creditBalance.balance, held: s.creditBalance.held, openedAt: s.creditBalance.openedAt,
  }).from(s.creditBalance).innerJoin(s.member, eq(s.member.id, s.creditBalance.memberId))
    .where(term ? sql`${s.member.callsign} LIKE ${`%${term.replace(/[\\%_]/g, c => `\\${c}`)}%`}` : undefined)
    .orderBy(asc(s.member.callsign))
  return rows.map(r => ({ ...r, available: availableCredits(r.balance, r.held) }))
}

/** Manuelle Buchung, plus oder minus, nur mit Grund */
export async function manualBooking(db: Db, actor: Actor, input: { memberId: number, amount: number, reason: string }, now = new Date()) {
  const amount = Math.trunc(input.amount)
  const reason = input.reason.trim()
  if (!amount) throw new ServiceError('Bitte einen Betrag ungleich 0 angeben.', 400)
  if (Math.abs(amount) > CREDIT_LIMITS.manual) throw new ServiceError('Der Betrag ist zu groß.', 400)
  if (reason.length < 3) throw new ServiceError('Bitte einen Grund angeben.', 400)
  const [acc] = await db.select({ id: s.creditBalance.memberId }).from(s.creditBalance).where(eq(s.creditBalance.memberId, input.memberId)).limit(1)
  if (!acc) throw new ServiceError('Diese Person hat noch kein Credits-Konto.', 409)
  const id = await book(db, { memberId: input.memberId, amount, source: 'manual', note: 'Manuelle Buchung', reason, byId: actor.id }, now)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'credits.manual', entity: 'credit_entry', entityId: String(id), data: { memberId: input.memberId, amount } })
  const st = await loadCreditsSettings(db)
  await notifyMembers(db, [input.memberId], {
    title: `${formatCredits(amount, { sign: true })} ${st.currency}`,
    body: `Manuelle Buchung durch ${actor.callsign}: ${reason}`,
    link: '/portal/bibliothek?reiter=konto',
  }, now)
  return { id }
}

/**
 * Nachtprüfung: Kontostand und Vormerkungen im Zwischenspeicher gegen Journal und offene Vormerkungen. Abweichungen werden
 * korrigiert und gemeldet (Rückgabe), die Buchungen selbst bleiben unangetastet.
 */
export async function verifyBalances(db: Db, now = new Date()) {
  const [sums, holds, cache] = await Promise.all([
    db.select({ memberId: s.creditEntry.memberId, sum: sql<number>`SUM(${s.creditEntry.amount})`.mapWith(Number) }).from(s.creditEntry).groupBy(s.creditEntry.memberId),
    db.select({ memberId: s.creditHold.memberId, sum: sql<number>`SUM(${s.creditHold.amount})`.mapWith(Number) }).from(s.creditHold).where(eq(s.creditHold.status, 'open')).groupBy(s.creditHold.memberId),
    db.select({ memberId: s.creditBalance.memberId, balance: s.creditBalance.balance, held: s.creditBalance.held }).from(s.creditBalance),
  ])
  const sumOf = new Map(sums.map(r => [r.memberId, r.sum]))
  const heldOf = new Map(holds.map(r => [r.memberId, r.sum]))
  const fixed: { memberId: number, balance: [number, number], held: [number, number] }[] = []
  for (const c of cache) {
    const want = sumOf.get(c.memberId) ?? 0
    const wantHeld = heldOf.get(c.memberId) ?? 0
    if (want === c.balance && wantHeld === c.held) continue
    await db.update(s.creditBalance).set({ balance: want, held: wantHeld, updatedAt: now }).where(eq(s.creditBalance.memberId, c.memberId))
    fixed.push({ memberId: c.memberId, balance: [c.balance, want], held: [c.held, wantHeld] })
  }
  const missing = [...sumOf.keys()].filter(id => !cache.some(c => c.memberId === id))
  for (const memberId of missing) {
    await db.insert(s.creditBalance).ignore().values({ memberId, balance: sumOf.get(memberId) ?? 0, held: heldOf.get(memberId) ?? 0, openedAt: now, updatedAt: now })
    fixed.push({ memberId, balance: [0, sumOf.get(memberId) ?? 0], held: [0, heldOf.get(memberId) ?? 0] })
  }
  return { checked: cache.length, fixed }
}

/** Mitglieder ohne Entlassung für die Auswahl bei der manuellen Buchung (nur mit Konto) */
export async function accountOptions(db: Db) {
  return db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.creditBalance).innerJoin(s.member, eq(s.member.id, s.creditBalance.memberId))
    .where(isNull(s.member.dischargedOn)).orderBy(asc(s.member.callsign))
}
