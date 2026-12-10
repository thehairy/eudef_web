import type { GlobalEvent } from './credits.ts'
import type { EventType } from './missions/event.ts'

/*
 * Punkteshop, Paket 6: Spenden. Spenden bleiben Spenden: Man kauft damit weder Credits noch Items. Das Geld geht an
 * eine Privatperson (PayPal-Knöpfe aus den Einstellungen); ein Superuser trägt jeden Eingang mit Mitglied, Betrag,
 * Gebühr und Datum ein (der „einfache Weg“ aus dem Plan). Beträge sind ganze Cent.
 * Spendenziel je Zeitraum (Monat, Quartal oder Jahr; Betrag mit Ausnahmen je Zeitraum). Was zählt: ab dem
 * Mindestbetrag der volle Betrag, darunter das, was nach Gebühren ankommt.
 * Ein erreichtes Ziel kann einen Credits-Bonus für alle im Folgezeitraum freischalten (globales Event in den
 * Credits-Regeln); die Kopplung ist abschaltbar.
 */

export const DONATIONS_SETTING = 'donations'
export const DONATION_PERIODS = ['month', 'quarter', 'year'] as const
export type DonationPeriod = (typeof DONATION_PERIODS)[number]
export const DONATION_PERIOD_LABELS: Readonly<Record<DonationPeriod, string>> = { month: 'Monat', quarter: 'Quartal', year: 'Jahr' }
export const DONATION_METHODS = [
  { key: 'paypal', label: 'PayPal' },
  { key: 'transfer', label: 'Überweisung' },
  { key: 'other', label: 'Sonstiges' },
] as const
export type DonationMethod = (typeof DONATION_METHODS)[number]['key']
export const donationMethodLabel = (k: string) => DONATION_METHODS.find(m => m.key === k)?.label ?? k

export interface DonationButton {
  label: string
  /** https-Link, z. B. https://www.paypal.me/name/5 */
  url: string
}

export interface DonationSettings {
  /** Spenden zeigen (Knöpfe, Ziel); der Feature-Schalter shop.donations regelt, wer es sieht */
  enabled: boolean
  /** Wer das Geld bekommt (Anzeige und Pflichtangabe) */
  recipient: string
  /** Hinweis bei den Knöpfen, z. B. „Gib bei PayPal deinen Rufnamen an.“ */
  hint: string
  buttons: DonationButton[]
  /** Wo die Knöpfe und das Ziel stehen */
  places: { dashboard: boolean, shop: boolean, landing: boolean }
  goal: {
    period: DonationPeriod
    /** Ziel in Cent; 0 = kein Ziel */
    amount: number
    /** Abweichendes Ziel je Zeitraum, Schlüssel wie periodKey (2026-12, 2026-Q4, 2026) */
    overrides: Record<string, number>
  }
  /** Ab diesem Betrag (Cent) zählt die Spende voll, darunter nach Gebühren */
  minAmount: number
  /** Gebühr des Zahlungswegs zum Vorschlagen: Prozent (zwei Nachkommastellen) plus fester Betrag in Cent */
  fee: { pct: number, fixed: number }
  /** Credits-Bonus im Folgezeitraum, wenn das Ziel erreicht ist (Faktor auf die Teilnahme in %, z. B. 200) */
  bonus: { enabled: boolean, factor: number, types: EventType[] }
  /** Gäste und Mitglieder sehen die Summe; aus = nur Superuser */
  publicSum: boolean
  /** Namen von Spendern mit Zustimmung beim Ziel zeigen */
  showNames: boolean
}

export const DEFAULT_DONATION_SETTINGS: DonationSettings = {
  enabled: false,
  recipient: '',
  hint: 'Gib bei der Spende deinen Rufnamen an, damit wir sie dir zuordnen können.',
  buttons: [],
  places: { dashboard: true, shop: true, landing: false },
  goal: { period: 'month', amount: 0, overrides: {} },
  minAmount: 500,
  fee: { pct: 2.49, fixed: 35 },
  bonus: { enabled: false, factor: 200, types: [] },
  publicSum: true,
  showNames: true,
}

export const DONATION_LIMITS = { amount: 10_000_000, buttons: 6, label: 40, url: 300, recipient: 120, hint: 300, note: 500, overrides: 60, reference: 64 } as const

const EVENT_TYPES: readonly EventType[] = ['main_event', 'off_duty', 'drill', 'training']
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {})
const int = (v: unknown, d: number, min = 0, max: number = DONATION_LIMITS.amount) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : Number.NaN
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d
}
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
const str = (v: unknown, d: string, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : d)
export const PERIOD_KEY_RE = /^\d{4}(?:-(?:0[1-9]|1[0-2])|-Q[1-4])?$/

export function normalizeDonationSettings(raw: unknown): DonationSettings {
  const r = obj(raw)
  const d = DEFAULT_DONATION_SETTINGS
  const places = obj(r.places)
  const goal = obj(r.goal)
  const fee = obj(r.fee)
  const bonus = obj(r.bonus)
  const period = DONATION_PERIODS.includes(goal.period as DonationPeriod) ? goal.period as DonationPeriod : d.goal.period
  const overrides: Record<string, number> = {}
  for (const [k, v] of Object.entries(obj(goal.overrides)).slice(0, DONATION_LIMITS.overrides)) {
    if (PERIOD_KEY_RE.test(k) && periodOfKey(k) === period) overrides[k] = int(v, 0)
  }
  const pct = typeof fee.pct === 'number' && Number.isFinite(fee.pct) ? Math.min(50, Math.max(0, Math.round(fee.pct * 100) / 100)) : d.fee.pct
  return {
    enabled: bool(r.enabled, d.enabled),
    recipient: str(r.recipient, d.recipient, DONATION_LIMITS.recipient),
    hint: str(r.hint, d.hint, DONATION_LIMITS.hint),
    buttons: (Array.isArray(r.buttons) ? r.buttons : []).slice(0, DONATION_LIMITS.buttons).map((b) => {
      const o = obj(b)
      return { label: str(o.label, '', DONATION_LIMITS.label), url: str(o.url, '', DONATION_LIMITS.url) }
    }).filter(b => b.label || b.url),
    places: { dashboard: bool(places.dashboard, d.places.dashboard), shop: bool(places.shop, d.places.shop), landing: bool(places.landing, d.places.landing) },
    goal: { period, amount: int(goal.amount, d.goal.amount), overrides },
    minAmount: int(r.minAmount, d.minAmount),
    fee: { pct, fixed: int(fee.fixed, d.fee.fixed, 0, 10_000) },
    bonus: {
      enabled: bool(bonus.enabled, d.bonus.enabled),
      factor: int(bonus.factor, d.bonus.factor, 100, 1000),
      types: (Array.isArray(bonus.types) ? bonus.types : []).filter((t): t is EventType => EVENT_TYPES.includes(t as EventType)),
    },
    publicSum: bool(r.publicSum, d.publicSum),
    showNames: bool(r.showNames, d.showNames),
  }
}

/** https-Link mit Punkt im Hostnamen, ohne Leerzeichen. Per URL-Parser statt Regex (CodeQL: Regex mit Rückverfolgung) */
function isHttpsLink(v: string): boolean {
  if (!v || v.length > 500 || /\s/.test(v)) return false
  try {
    const u = new URL(v)
    return u.protocol === 'https:' && u.hostname.includes('.') && !u.hostname.startsWith('.') && !u.hostname.endsWith('.')
  }
  catch {
    return false
  }
}

export function donationSettingsError(s: DonationSettings): string | null {
  for (const b of s.buttons) {
    if (!b.label) return 'Jeder Knopf braucht eine Beschriftung.'
    if (!isHttpsLink(b.url)) return `„${b.label}“: Bitte einen https-Link angeben.`
  }
  if (s.enabled && !s.recipient) return 'Bitte angeben, wer das Geld bekommt (Pflichtangabe für Impressum und Datenschutz).'
  if (s.enabled && !s.buttons.length) return 'Bitte mindestens einen Knopf mit Link anlegen.'
  return null
}

/* ------------------------------------------------------------------ Zeiträume (Europe/Berlin) */

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' })
/** Kalendertag in Berlin als YYYY-MM-DD */
export const donationDay = (d: Date) => dayFmt.format(d)

export function periodOfKey(key: string): DonationPeriod {
  return key.includes('Q') ? 'quarter' : key.length === 4 ? 'year' : 'month'
}

/** Zeitraum eines Tages (YYYY-MM-DD) */
export function periodKey(day: string, period: DonationPeriod): string {
  const y = day.slice(0, 4)
  const m = Number(day.slice(5, 7))
  if (period === 'year') return y
  if (period === 'quarter') return `${y}-Q${Math.ceil(m / 3)}`
  return day.slice(0, 7)
}

const pad = (n: number) => String(n).padStart(2, '0')
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

/** Erster und letzter Tag eines Zeitraums */
export function periodRange(key: string): { from: string, to: string } {
  const y = Number(key.slice(0, 4))
  const p = periodOfKey(key)
  if (p === 'year') return { from: `${y}-01-01`, to: `${y}-12-31` }
  if (p === 'quarter') {
    const q = Number(key.slice(6))
    const m1 = (q - 1) * 3 + 1
    return { from: `${y}-${pad(m1)}-01`, to: `${y}-${pad(m1 + 2)}-${lastDay(y, m1 + 2)}` }
  }
  const m = Number(key.slice(5, 7))
  return { from: `${key}-01`, to: `${key}-${lastDay(y, m)}` }
}

export function nextPeriod(key: string): string {
  const y = Number(key.slice(0, 4))
  const p = periodOfKey(key)
  if (p === 'year') return String(y + 1)
  if (p === 'quarter') {
    const q = Number(key.slice(6))
    return q === 4 ? `${y + 1}-Q1` : `${y}-Q${q + 1}`
  }
  const m = Number(key.slice(5, 7))
  return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`
}

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
export function periodLabel(key: string): string {
  const p = periodOfKey(key)
  if (p === 'year') return key
  if (p === 'quarter') return `${key.slice(5)} ${key.slice(0, 4)}`
  return `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`
}

/* ------------------------------------------------------------------ Beträge */

export const formatEuro = (cents: number) =>
  `${(cents / 100).toLocaleString('de-DE', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })} €`

/** „12,50“ oder „12.5“ → 1250; ungültig → null */
export function parseEuro(v: string): number | null {
  const t = v.trim().replace(/\s|€/g, '')
  if (!/^\d{1,6}(?:[.,]\d{1,2})?$/.test(t)) return null
  return Math.round(Number(t.replace(',', '.')) * 100)
}

/** Gebühr zum Vorschlagen (aufgerundet auf ganze Cent) */
export const suggestedFee = (amount: number, fee: DonationSettings['fee']) => (amount > 0 ? Math.min(amount, Math.ceil((amount * fee.pct) / 100 + fee.fixed)) : 0)

/** Was für das Ziel zählt: ab dem Mindestbetrag voll, darunter nach Gebühren */
export const countedAmount = (amount: number, fee: number, minAmount: number) => (amount >= minAmount ? amount : Math.max(0, amount - fee))

export const goalFor = (s: DonationSettings, key: string) => s.goal.overrides[key] ?? s.goal.amount

export interface GoalProgress {
  key: string
  label: string
  goal: number
  counted: number
  /** Fortschritt in Prozent (kann über 100 liegen) */
  pct: number
  reached: boolean
}

export function goalProgress(s: DonationSettings, key: string, counted: number): GoalProgress {
  const goal = goalFor(s, key)
  const pct = goal > 0 ? Math.floor((counted * 100) / goal) : 0
  return { key, label: periodLabel(key), goal, counted, pct, reached: goal > 0 && counted >= goal }
}

/** Globales Event für den Folgezeitraum eines erreichten Ziels (Id mit Präfix spende-) */
export const DONATION_EVENT_PREFIX = 'spende-'
export function donationBonusEvent(s: DonationSettings, reachedKey: string): GlobalEvent {
  const next = nextPeriod(reachedKey)
  const { from, to } = periodRange(next)
  return { id: `${DONATION_EVENT_PREFIX}${reachedKey}`, title: `Spendenziel ${periodLabel(reachedKey)}`, from, to, factor: s.bonus.factor, types: [...s.bonus.types] }
}

/**
 * Globale Events nach dem Stand der Spenden: Events ohne Präfix bleiben, laufende oder vergangene Spenden-Events
 * auch (ein angefangener Bonus wird nie zurückgenommen). Künftige ersetzt die Liste der erreichten Ziele; ein Bonus,
 * dessen Zeitraum noch läuft, kommt dazu (Ziel nachträglich erreicht). Ohne Kopplung fallen künftige weg.
 */
export function syncDonationEvents(events: readonly GlobalEvent[], s: DonationSettings, reachedKeys: readonly string[], today: string): GlobalEvent[] {
  const keep = events.filter(e => !e.id.startsWith(DONATION_EVENT_PREFIX) || e.from <= today)
  if (!s.bonus.enabled) return keep
  const have = new Set(keep.map(e => e.id))
  const add = reachedKeys.map(k => donationBonusEvent(s, k)).filter(e => !have.has(e.id) && e.to >= today)
  return [...keep, ...add]
}

/* ------------------------------------------------------------------ Eingaben */

export interface DonationInput {
  memberId: number | null
  amount: number
  fee: number
  receivedOn: string
  method: DonationMethod
  reference: string
  named: boolean
  note: string
}

export function donationInputError(d: DonationInput, today: string): string | null {
  if (!Number.isInteger(d.amount) || d.amount < 1) return 'Bitte einen Betrag angeben.'
  if (d.amount > DONATION_LIMITS.amount) return 'Der Betrag ist zu hoch.'
  if (!Number.isInteger(d.fee) || d.fee < 0) return 'Die Gebühr darf nicht negativ sein.'
  if (d.fee > d.amount) return 'Die Gebühr ist höher als der Betrag.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.receivedOn)) return 'Bitte das Datum des Eingangs angeben.'
  if (d.receivedOn > today) return 'Das Datum liegt in der Zukunft.'
  if (!DONATION_METHODS.some(m => m.key === d.method)) return 'Unbekannter Zahlungsweg.'
  if (d.reference.length > DONATION_LIMITS.reference) return 'Die Referenz ist zu lang.'
  if (d.note.length > DONATION_LIMITS.note) return 'Die Notiz ist zu lang.'
  if (d.named && d.memberId == null) return 'Namentlich danken geht nur mit Mitglied.'
  return null
}
