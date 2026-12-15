/**
 * Festgeld (FED-13): Einstellungen, Inflationswerte (Index aus den Reglern, Preisentwicklung im Shop, Geldmenge),
 * Anlegen, vorzeitig Auflösen, Auszahlen fälliger Anlagen (Job credits:deposits) samt automatischer Neuanlage, die
 * eigene Ansicht (Meine Bibliothek › Festgeld) und die Übersicht im Adminpanel. Regeln: @eudef/domain credit-deposits.ts.
 * Angelegtes Geld ist eine Vormerkung der Art `deposit`: Kontostand bleibt, verfügbar sinkt, Monatszinsen laufen nicht darauf.
 */
import { and, asc, desc, eq, gte, inArray, isNull, lte, schema as s, sql } from '@eudef/db'
import {
  addCalendarDays, berlinDate, CART_TYPES, DEPOSIT_HOLD, DEPOSIT_SETTING, type DepositSettings, depositEarlyFee, depositFactor, depositInterest,
  depositMaxAmount, depositMonthly, depositRate, depositRequestError, depositSettingsError, type DepositSource, formatCredits,
  normalizeDepositSettings,
} from '@eudef/domain'
import { liveIndex, loadRegulators } from './credit-regulators.ts'
import { book, ensureAccount, loadCreditsSettings, placeHold, releaseHold } from './credits.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { shopNotify } from './shop-notify.ts'

const DAY_MS = 24 * 60 * 60 * 1000
const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const pctText = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })
const holdRef = (id: number) => `deposit:${id}`
const toBp = (pct: number) => Math.round(pct * 100)
const fromBp = (bp: number) => bp / 100

/* ------------------------------------------------------------------ Einstellungen */

export async function loadDepositSettings(db: Db): Promise<DepositSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, DEPOSIT_SETTING)).limit(1)
  return normalizeDepositSettings(row?.value)
}

/** Durchschnittspreis der aktiven Katalog-Produkte (Warenkorb-Arten, kein Marktplatz, Preis über 0) */
async function catalogAverage(db: Db): Promise<number | null> {
  const [r] = await db.select({ avg: sql<number | null>`AVG(${s.shopProduct.price})`.mapWith(v => (v == null ? null : Number(v))) }).from(s.shopProduct)
    .where(and(eq(s.shopProduct.status, 'active'), isNull(s.shopProduct.marketStatus), inArray(s.shopProduct.type, [...CART_TYPES]), sql`${s.shopProduct.price} > 0`))
  return r?.avg && r.avg > 0 ? Math.round(r.avg * 100) / 100 : null
}

export type DepositPatch = Omit<DepositSettings, 'link'> & { link: Omit<DepositSettings['link'], 'priceBase'> }

/** Speichern (nur Superuser). Wechselt die Kopplung auf die Preisentwicklung und fehlt deren Basis, gilt jetzt = 100. */
export async function saveDepositSettings(db: Db, actor: Actor, patch: DepositPatch, now = new Date()): Promise<DepositSettings> {
  const before = await loadDepositSettings(db)
  const next = normalizeDepositSettings({ ...patch, link: { ...patch.link, priceBase: before.link.priceBase } })
  const err = depositSettingsError(next)
  if (err) throw new ServiceError(err, 400)
  if (next.link.source === 'prices' && !next.link.priceBase) {
    const avg = await catalogAverage(db)
    if (avg) next.link.priceBase = { at: now.toISOString(), avg }
  }
  await db.insert(s.setting).values({ key: DEPOSIT_SETTING, value: next, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'credits.deposits', entity: 'setting', entityId: DEPOSIT_SETTING, data: { ...next } })
  return next
}

/* ------------------------------------------------------------------ Inflation */

export interface InflationValue {
  value: number | null
  text: string
}

/** Heutige Werte aller Quellen (100 = wie bei der Basis); `none` hat keinen Wert */
export async function inflationValues(db: Db, st: DepositSettings, now = new Date()): Promise<Record<DepositSource, InflationValue>> {
  const since = new Date(now.getTime() - 30 * DAY_MS)
  const [live, avg, [bal], [flow]] = await Promise.all([
    liveIndex(db),
    catalogAverage(db),
    db.select({ sum: sql<number>`COALESCE(SUM(${s.creditBalance.balance}), 0)`.mapWith(Number) }).from(s.creditBalance),
    db.select({ sum: sql<number>`COALESCE(SUM(${s.creditEntry.amount}), 0)`.mapWith(Number) }).from(s.creditEntry).where(gte(s.creditEntry.createdAt, since)),
  ])
  const r1 = (v: number) => Math.round(v * 10) / 10
  const base = st.link.priceBase
  const prices = base && avg ? r1((avg / base.avg) * 100) : null
  const total = bal?.sum ?? 0
  const before = total - (flow?.sum ?? 0)
  const money = before > 0 ? r1((total / before) * 100) : null
  const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${pctText(Math.abs(r1(v)))} %`
  return {
    index: { value: live.index, text: live.index != null ? `heute ${pctText(live.index)}` : live.product ? 'noch keine Basis' : 'kein Bezugs-Item gewählt' },
    prices: {
      value: prices,
      text: prices == null
        ? (avg ? 'Basis wird beim Speichern gesetzt' : 'keine Produkte im Katalog')
        : `heute ${pctText(prices)} · ${prices === 100 ? 'Preise seit der Basis unverändert' : `Preise seit der Basis ${signed(prices - 100)}`}`,
    },
    money: { value: money, text: money == null ? 'noch keine Credits im Umlauf' : `heute ${pctText(money)} · ${signed(money - 100)} in 30 Tagen` },
    none: { value: null, text: 'Faktor 1' },
  }
}

async function currentValue(db: Db, st: DepositSettings, now: Date): Promise<number | null> {
  if (st.link.source === 'none') return null
  return (await inflationValues(db, st, now))[st.link.source].value
}

/* ------------------------------------------------------------------ Anlegen, auflösen, auszahlen */

async function openOf(db: Db, memberId: number) {
  return db.select().from(s.creditDeposit).where(and(eq(s.creditDeposit.memberId, memberId), eq(s.creditDeposit.status, 'open')))
}

interface CreateInput { amount: number, days: number, renew: boolean, prevId?: number | null }

/** Anlegen; prüft Grenzen und verfügbares Guthaben unter Sperre des Kontos. Satz und Zinsen stehen danach fest. */
async function create(db: Db, memberId: number, input: CreateInput, now: Date) {
  const [st, credits] = await Promise.all([loadDepositSettings(db), loadCreditsSettings(db)])
  if (!credits.enabled) throw new ServiceError(`${credits.currency} sind zurzeit aus.`, 409)
  if (!await ensureAccount(db, memberId, now)) throw new ServiceError(`Du hast noch kein ${credits.currency}-Konto.`, 409)
  const tier = st.tiers.find(t => t.days === input.days)
  const value = await currentValue(db, st, now)
  return db.transaction(async (tx) => {
    const [acc] = await tx.select({ balance: s.creditBalance.balance, held: s.creditBalance.held }).from(s.creditBalance).where(eq(s.creditBalance.memberId, memberId)).for('update')
    const open = await openOf(tx, memberId)
    const running = open.reduce((a, d) => a + d.amount, 0)
    const err = depositRequestError({ amount: input.amount, days: input.days, available: (acc?.balance ?? 0) - (acc?.held ?? 0), running, count: open.length }, st, credits.currency)
    if (err || !tier) throw new ServiceError(err ?? 'Diese Laufzeit gibt es nicht.', 400)
    const rate = depositRate(tier.pct, value, st.link)
    const startedOn = berlinDate(now)
    const row = {
      memberId, amount: input.amount, days: tier.days, rateBp: toBp(rate), baseBp: toBp(tier.pct), source: st.link.source,
      valueBp: value != null && st.link.source !== 'none' ? Math.round(value * 100) : null, interest: depositInterest(input.amount, rate),
      startedOn, dueOn: addCalendarDays(startedOn, tier.days), status: 'open' as const, renew: st.allowRenew && input.renew, prevId: input.prevId ?? null, createdAt: now,
    }
    const [ins] = await tx.insert(s.creditDeposit).values(row)
    const id = (ins as unknown as { insertId: number }).insertId
    await placeHold(tx, { memberId, kind: DEPOSIT_HOLD, ref: holdRef(id), amount: input.amount, note: `Festgeld ${tier.days} Tage zu ${pctText(rate)} %, bis ${row.dueOn}` }, now)
    return { id, ...row, pct: rate }
  })
}

export async function createDeposit(db: Db, memberId: number, input: { amount: number, days: number, renew: boolean }, now = new Date()) {
  const d = await create(db, memberId, input, now)
  return { id: d.id, amount: d.amount, days: d.days, pct: d.pct, interest: d.interest, dueOn: d.dueOn }
}

/** Vorzeitig auflösen: Zinsen verfallen, je nach Einstellung mit Gebühr auf den Betrag (Senke) */
export async function endDeposit(db: Db, memberId: number, id: number, now = new Date()) {
  const st = await loadDepositSettings(db)
  if (st.early === 'no') throw new ServiceError('Festgeld lässt sich nicht vorzeitig auflösen.', 409)
  const [d] = await db.select().from(s.creditDeposit).where(and(eq(s.creditDeposit.id, id), eq(s.creditDeposit.memberId, memberId))).limit(1)
  if (!d) throw new ServiceError('Dieses Festgeld gibt es nicht.', 404)
  if (d.status !== 'open') throw new ServiceError('Dieses Festgeld ist schon beendet.', 409)
  const fee = depositEarlyFee(d.amount, st)
  const [upd] = await db.update(s.creditDeposit).set({ status: 'early', fee, endedAt: now }).where(and(eq(s.creditDeposit.id, d.id), eq(s.creditDeposit.status, 'open')))
  if (!(upd as unknown as { affectedRows: number }).affectedRows) throw new ServiceError('Dieses Festgeld ist schon beendet.', 409)
  await releaseHold(db, memberId, DEPOSIT_HOLD, holdRef(d.id), now)
  if (fee) {
    await book(db, {
      memberId, amount: -fee, source: 'deposit', ref: holdRef(d.id), dedupeKey: `deposit:${d.id}:fee`,
      note: `Festgeld vorzeitig aufgelöst · ${d.days} Tage zu ${pctText(fromBp(d.rateBp))} %`, reason: `Gebühr ${pctText(st.earlyFeePct)} %, Zinsen verfallen`,
    }, now)
  }
  return { id: d.id, returned: d.amount - fee, fee }
}

/** Eine fällige Anlage auszahlen: Sperre lösen, Zinsen buchen, ggf. neu anlegen, Glocke (+ Discord „Shop“, Standard aus) */
async function payOut(db: Db, d: typeof s.creditDeposit.$inferSelect, now: Date) {
  const [upd] = await db.update(s.creditDeposit).set({ status: 'paid', endedAt: now }).where(and(eq(s.creditDeposit.id, d.id), eq(s.creditDeposit.status, 'open')))
  if (!(upd as unknown as { affectedRows: number }).affectedRows) return null
  await releaseHold(db, d.memberId, DEPOSIT_HOLD, holdRef(d.id), now)
  const pct = pctText(fromBp(d.rateBp))
  await book(db, {
    memberId: d.memberId, amount: d.interest, source: 'deposit', ref: holdRef(d.id), dedupeKey: `deposit:${d.id}:interest`,
    note: `Festgeld fällig · ${d.days} Tage zu ${pct} %`, reason: `${formatCredits(d.amount)} wieder frei, Zinsen gutgeschrieben`,
  }, now)
  const cur = (await loadCreditsSettings(db)).currency
  let renewed: Awaited<ReturnType<typeof create>> | null = null
  let renewText = ''
  if (d.renew) {
    try {
      renewed = await create(db, d.memberId, { amount: d.amount + d.interest, days: d.days, renew: true, prevId: d.id }, now)
      renewText = ` Neu angelegt: ${formatCredits(renewed.amount)} für ${renewed.days} Tage zu ${pctText(renewed.pct)} %, bis ${renewed.dueOn.split('-').reverse().join('.')}.`
    }
    catch (e) {
      renewText = ` Nicht neu angelegt: ${e instanceof Error ? e.message : 'unbekannter Fehler'}`
    }
  }
  await shopNotify(db, [d.memberId], {
    title: `Festgeld fällig: ${formatCredits(d.interest, { sign: true })} ${cur}`,
    body: `${formatCredits(d.amount)} ${cur} sind wieder frei, dazu ${formatCredits(d.interest)} Zinsen (${pct} %).${renewText}`,
    link: '/portal/bibliothek?reiter=festgeld',
    dedupeKey: `deposit-due:${d.id}`,
  }, now)
  return { interest: d.interest, renewed: !!renewed }
}

/** Job credits:deposits (täglich): alle Anlagen auszahlen, deren Fälligkeitstag (Berlin) erreicht ist */
export async function runDeposits(db: Db, now = new Date()) {
  const due = await db.select().from(s.creditDeposit).where(and(eq(s.creditDeposit.status, 'open'), lte(s.creditDeposit.dueOn, berlinDate(now)))).orderBy(asc(s.creditDeposit.id))
  const res = { paid: 0, renewed: 0, interest: 0 }
  for (const d of due) {
    const r = await payOut(db, d, now)
    if (!r) continue
    res.paid++
    res.interest += r.interest
    if (r.renewed) res.renewed++
  }
  return res
}

/* ------------------------------------------------------------------ Ansichten */

const tierRates = (st: DepositSettings, value: number | null) =>
  st.tiers.map(t => ({ days: t.days, basePct: t.pct, pct: depositRate(t.pct, value, st.link), monthly: depositMonthly(depositRate(t.pct, value, st.link), t.days) }))

const depositOut = (d: typeof s.creditDeposit.$inferSelect) => ({
  id: d.id, amount: d.amount, days: d.days, pct: fromBp(d.rateBp), interest: d.interest, fee: d.fee, startedOn: d.startedOn, dueOn: d.dueOn,
  status: d.status, renew: d.renew, createdAt: d.createdAt, endedAt: d.endedAt,
})

/** Meine Bibliothek › Festgeld: Sätze heute, Kontostand, eigene Anlagen, Satzverlauf der letzten Monate (nur Index) */
export async function depositView(db: Db, memberId: number, now = new Date()) {
  const [st, credits, [acc], mine] = await Promise.all([
    loadDepositSettings(db),
    loadCreditsSettings(db),
    db.select({ balance: s.creditBalance.balance, held: s.creditBalance.held }).from(s.creditBalance).where(eq(s.creditBalance.memberId, memberId)).limit(1),
    db.select().from(s.creditDeposit).where(eq(s.creditDeposit.memberId, memberId)).orderBy(desc(s.creditDeposit.createdAt), desc(s.creditDeposit.id)).limit(60),
  ])
  const values = await inflationValues(db, st, now)
  const value = st.link.source === 'none' ? null : values[st.link.source].value
  const open = mine.filter(d => d.status === 'open').sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.id - b.id)
  const running = open.reduce((a, d) => a + d.amount, 0)
  const balance = acc?.balance ?? 0
  const available = balance - (acc?.held ?? 0)
  // Satzverlauf: Index der letzten Monatsabschlüsse und heute, gerechnet mit den heutigen Grundzinsen
  let history: { label: string, value: number, pct: number }[] = []
  const ref = st.tiers.find(t => t.days === 30) ?? st.tiers[Math.floor(st.tiers.length / 2)]
  if (st.link.source === 'index' && ref) {
    const periods = await db.select({ period: s.creditPeriod.period, indexBp: s.creditPeriod.indexBp }).from(s.creditPeriod).orderBy(desc(s.creditPeriod.period)).limit(5)
    const pts = periods.filter(p => p.indexBp != null).reverse().map(p => ({ label: MONTHS[Number(p.period.slice(5, 7)) - 1]!, value: p.indexBp! / 100 }))
    if (value != null) pts.push({ label: MONTHS[Number(berlinDate(now).slice(5, 7)) - 1]!, value })
    if (pts.length >= 2) history = pts.map(p => ({ ...p, pct: depositRate(ref.pct, p.value, st.link) }))
  }
  return {
    currency: credits.currency,
    creditsEnabled: credits.enabled,
    account: !!acc,
    visible: (credits.enabled && st.enabled) || mine.length > 0,
    settings: {
      enabled: st.enabled, minAmount: st.minAmount, maxTotal: st.maxTotal, maxCount: st.maxCount, early: st.early,
      earlyFeePct: st.earlyFeePct, allowRenew: st.allowRenew, source: st.link.source,
    },
    value,
    factor: depositFactor(value, st.link),
    tiers: tierRates(st, value),
    historyDays: ref?.days ?? 30,
    history,
    summary: { balance, available, running, count: open.length, expected: open.reduce((a, d) => a + d.interest, 0), maxAmount: depositMaxAmount(available, running, st) },
    open: open.map(d => ({ ...depositOut(d), earlyFee: depositEarlyFee(d.amount, st) })),
    done: mine.filter(d => d.status !== 'open').slice(0, 20).map(depositOut),
  }
}

/** Adminpanel › Shop › Credits › Festgeld: Einstellungen, alle Quellen mit heutigem Wert, Monatszins zum Vergleich, Übersicht */
export async function adminDepositView(db: Db, now = new Date()) {
  const [st, credits, reg, rows, [bal]] = await Promise.all([
    loadDepositSettings(db),
    loadCreditsSettings(db),
    loadRegulators(db),
    db.select({
      id: s.creditDeposit.id, memberId: s.creditDeposit.memberId, callsign: s.member.callsign, amount: s.creditDeposit.amount, days: s.creditDeposit.days,
      rateBp: s.creditDeposit.rateBp, interest: s.creditDeposit.interest, startedOn: s.creditDeposit.startedOn, dueOn: s.creditDeposit.dueOn, renew: s.creditDeposit.renew,
    }).from(s.creditDeposit).innerJoin(s.member, eq(s.member.id, s.creditDeposit.memberId)).where(eq(s.creditDeposit.status, 'open')).orderBy(asc(s.creditDeposit.dueOn), asc(s.creditDeposit.id)),
    db.select({ sum: sql<number>`COALESCE(SUM(${s.creditBalance.balance}), 0)`.mapWith(Number) }).from(s.creditBalance),
  ])
  const values = await inflationValues(db, st, now)
  const in30 = addCalendarDays(berlinDate(now), 30)
  const total = rows.reduce((a, r) => a + r.amount, 0)
  return {
    currency: credits.currency,
    creditsEnabled: credits.enabled,
    settings: st,
    values,
    monthly: { enabled: reg.interest.enabled, pct: reg.interest.pct, maxBalance: reg.interest.maxBalance, cap: reg.interest.cap },
    overview: {
      total,
      count: rows.length,
      members: new Set(rows.map(r => r.memberId)).size,
      share: (bal?.sum ?? 0) > 0 ? Math.round((total / bal!.sum) * 100) : 0,
      interest: rows.reduce((a, r) => a + r.interest, 0),
      interest30: rows.filter(r => r.dueOn <= in30).reduce((a, r) => a + r.interest, 0),
      avgDays: rows.length ? Math.round(rows.reduce((a, r) => a + r.days, 0) / rows.length) : 0,
    },
    rows: rows.map(r => ({ id: r.id, callsign: r.callsign, amount: r.amount, days: r.days, pct: fromBp(r.rateBp), interest: r.interest, startedOn: r.startedOn, dueOn: r.dueOn, renew: r.renew })),
  }
}

/** Für den Kontoauszug: offen angelegte Summe und alle Anlagen einer Person (Zeilen „Festgeld angelegt“) */
export async function depositStatementRows(db: Db, memberId: number) {
  return db.select({
    id: s.creditDeposit.id, amount: s.creditDeposit.amount, days: s.creditDeposit.days, rateBp: s.creditDeposit.rateBp,
    dueOn: s.creditDeposit.dueOn, status: s.creditDeposit.status, at: s.creditDeposit.createdAt,
  }).from(s.creditDeposit).where(eq(s.creditDeposit.memberId, memberId)).orderBy(desc(s.creditDeposit.createdAt))
}
