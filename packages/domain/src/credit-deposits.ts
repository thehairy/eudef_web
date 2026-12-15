import { roundCredits } from './credits.ts'

/*
 * Festgeld (FED-13): Mitglieder legen Credits für eine feste Laufzeit an. Die Credits sind bis zum Ende gesperrt
 * (Vormerkung der Art `deposit`, Kontostand bleibt, „verfügbar“ sinkt) und kommen dann mit Zinsen zurück. Der Zinssatz
 * entsteht beim Anlegen aus dem Grundzins der Laufzeit und der Inflation und gilt fest für die ganze Laufzeit.
 * Reine Regeln ohne Datenbank; Ablauf in apps/web/server/lib/credit-deposits.ts.
 */

export const DEPOSIT_SETTING = 'credits.deposits'
/** Art der Vormerkung und Quelle der Buchungen */
export const DEPOSIT_HOLD = 'deposit'

export const DEPOSIT_SOURCES = ['index', 'prices', 'money', 'none'] as const
export type DepositSource = (typeof DEPOSIT_SOURCES)[number]
export const DEPOSIT_EARLY = ['no', 'forfeit', 'fee'] as const
export type DepositEarly = (typeof DEPOSIT_EARLY)[number]

export interface DepositTier {
  days: number
  /** Grundzins für die ganze Laufzeit bei Inflationswert 100 (eine Nachkommastelle) */
  pct: number
}

/** Stand bei der Basis der Preisentwicklung (Durchschnittspreis der Katalog-Produkte = 100) */
export interface PriceBase {
  at: string
  avg: number
}

export interface DepositLink {
  source: DepositSource
  direction: 'up' | 'down'
  /** Prozent: 100 = Wert 110 → Grundzins × 1,1 */
  strength: number
  /** Untergrenze und Obergrenze als Vielfaches des Grundzinses */
  min: number
  max: number
  /** Festgeld zählt nicht zum Umlauf im Inflationsindex */
  excludeFromIndex: boolean
  priceBase: PriceBase | null
}

export interface DepositSettings {
  enabled: boolean
  /** Mindestbetrag je Anlage */
  minAmount: number
  /** Höchstens so viel gleichzeitig angelegt je Mitglied; 0 = keine Grenze */
  maxTotal: number
  /** Höchstens so viele Anlagen gleichzeitig; 0 = keine Grenze */
  maxCount: number
  early: DepositEarly
  /** Gebühr beim vorzeitigen Auflösen in Prozent des Betrags (nur bei `fee`) */
  earlyFeePct: number
  /** Mitglieder dürfen „automatisch neu anlegen“ wählen */
  allowRenew: boolean
  tiers: DepositTier[]
  link: DepositLink
}

export const DEPOSIT_LIMITS = { days: 365, tiers: 12, pct: 100, amount: 1_000_000, count: 50, strength: 500, factor: 10 } as const

export const DEFAULT_DEPOSIT_SETTINGS: DepositSettings = {
  enabled: false,
  minAmount: 100,
  maxTotal: 2000,
  maxCount: 3,
  early: 'fee',
  earlyFeePct: 10,
  allowRenew: true,
  tiers: [{ days: 7, pct: 0.5 }, { days: 14, pct: 1.2 }, { days: 30, pct: 3 }, { days: 60, pct: 6.5 }, { days: 90, pct: 10.5 }],
  link: { source: 'index', direction: 'up', strength: 100, min: 0.5, max: 1.5, excludeFromIndex: true, priceBase: null },
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {})
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(',', '.')) : Number.NaN)
const int = (v: unknown, d: number, min: number, max: number) => {
  const n = num(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d
}
const dec = (v: unknown, d: number, max: number, places = 1) => {
  const n = num(v)
  const f = 10 ** places
  return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n * f) / f)) : d
}
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list as readonly unknown[]).includes(v) ? v as T : d

export function normalizeDepositSettings(raw: unknown): DepositSettings {
  const o = obj(raw)
  const d = DEFAULT_DEPOSIT_SETTINGS
  const l = obj(o.link)
  const pb = obj(l.priceBase)
  const avg = num(pb.avg)
  const tiers = Array.isArray(o.tiers)
    ? o.tiers.slice(0, DEPOSIT_LIMITS.tiers).map((t) => {
        const x = obj(t)
        return { days: int(x.days, 0, 0, DEPOSIT_LIMITS.days), pct: dec(x.pct, 0, DEPOSIT_LIMITS.pct) }
      }).filter(t => t.days > 0)
    : d.tiers.map(t => ({ ...t }))
  tiers.sort((a, b) => a.days - b.days)
  const min = dec(l.min, d.link.min, DEPOSIT_LIMITS.factor, 2)
  return {
    enabled: bool(o.enabled, d.enabled),
    minAmount: int(o.minAmount, d.minAmount, 1, DEPOSIT_LIMITS.amount),
    maxTotal: int(o.maxTotal, d.maxTotal, 0, DEPOSIT_LIMITS.amount),
    maxCount: int(o.maxCount, d.maxCount, 0, DEPOSIT_LIMITS.count),
    early: pick(o.early, DEPOSIT_EARLY, d.early),
    earlyFeePct: dec(o.earlyFeePct, d.earlyFeePct, 100),
    allowRenew: bool(o.allowRenew, d.allowRenew),
    tiers,
    link: {
      source: pick(l.source, DEPOSIT_SOURCES, d.link.source),
      direction: pick(l.direction, ['up', 'down'] as const, d.link.direction),
      strength: int(l.strength, d.link.strength, 0, DEPOSIT_LIMITS.strength),
      min,
      max: Math.max(min, dec(l.max, d.link.max, DEPOSIT_LIMITS.factor, 2)),
      excludeFromIndex: bool(l.excludeFromIndex, d.link.excludeFromIndex),
      priceBase: typeof pb.at === 'string' && Number.isFinite(avg) && avg > 0 ? { at: pb.at, avg: Math.round(avg * 100) / 100 } : null,
    },
  }
}

/** Prüfung vor dem Speichern; null = in Ordnung */
export function depositSettingsError(s: DepositSettings): string | null {
  const days = s.tiers.map(t => t.days)
  if (new Set(days).size !== days.length) return 'Jede Laufzeit darf es nur einmal geben.'
  if (s.enabled && !s.tiers.length) return 'Festgeld braucht mindestens eine Laufzeit.'
  if (s.tiers.some(t => t.pct <= 0)) return 'Jede Laufzeit braucht einen Grundzins über 0.'
  if (s.maxTotal && s.maxTotal < s.minAmount) return 'Der Höchstbetrag liegt unter dem Mindestbetrag.'
  if (s.link.max < s.link.min) return 'Die Obergrenze liegt unter der Untergrenze.'
  return null
}

/* ------------------------------------------------------------------ Zinsen */

/**
 * Faktor auf den Grundzins aus dem Inflationswert (100 = wie bei der Basis): 1 ± Stärke × (Wert − 100) ÷ 100, zwischen
 * Unter- und Obergrenze. Ohne Kopplung oder ohne Wert (noch keine Basis) gilt 1.
 */
export function depositFactor(value: number | null, link: DepositLink): number {
  if (link.source === 'none' || value == null) return 1
  const sign = link.direction === 'up' ? 1 : -1
  const f = 1 + sign * (link.strength / 100) * ((value - 100) / 100)
  return Math.min(link.max, Math.max(link.min, f))
}

/** Zinssatz für die ganze Laufzeit, eine Nachkommastelle */
export function depositRate(basePct: number, value: number | null, link: DepositLink): number {
  return Math.max(0, Math.round(basePct * depositFactor(value, link) * 10) / 10)
}

/** Zinsen in ganzen Credits (kaufmännisch gerundet) */
export const depositInterest = (amount: number, pct: number) => Math.max(0, roundCredits((amount * pct) / 100))

/** Ungefähr so viel Prozent im Monat (30 Tage) */
export const depositMonthly = (pct: number, days: number) => (days > 0 ? Math.round((pct / (days / 30)) * 10) / 10 : 0)

/** Gebühr beim vorzeitigen Auflösen (nur bei „Möglich, Zinsen verfallen + Gebühr“) */
export const depositEarlyFee = (amount: number, s: Pick<DepositSettings, 'early' | 'earlyFeePct'>) =>
  s.early === 'fee' ? Math.min(amount, roundCredits((amount * s.earlyFeePct) / 100)) : 0

/** Kalendertag + Tage, „YYYY-MM-DD“ */
export function addCalendarDays(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export interface DepositRequest {
  amount: number
  days: number
  /** Verfügbares Guthaben vor dem Anlegen */
  available: number
  /** Schon angelegt (offen) */
  running: number
  count: number
}

/** Darf so angelegt werden? null = ja */
export function depositRequestError(r: DepositRequest, s: DepositSettings, currency = 'Credits'): string | null {
  const n = (x: number) => new Intl.NumberFormat('de-DE').format(x)
  if (!s.enabled) return 'Festgeld ist zurzeit ausgeschaltet.'
  if (!s.tiers.some(t => t.days === r.days)) return 'Diese Laufzeit gibt es nicht.'
  if (!Number.isInteger(r.amount) || r.amount <= 0) return 'Bitte einen Betrag angeben.'
  if (r.amount < s.minAmount) return `Mindestens ${n(s.minAmount)} ${currency}.`
  if (r.amount > r.available) return `Du hast nur ${n(Math.max(0, r.available))} ${currency} verfügbar.`
  if (s.maxTotal && r.running + r.amount > s.maxTotal) return `Höchstens ${n(s.maxTotal)} ${currency} gleichzeitig im Festgeld (noch ${n(Math.max(0, s.maxTotal - r.running))} möglich).`
  if (s.maxCount && r.count >= s.maxCount) return `Höchstens ${s.maxCount} ${s.maxCount === 1 ? 'Anlage' : 'Anlagen'} gleichzeitig.`
  return null
}

/** Wieviel lässt sich höchstens anlegen (Knopf „Alles“) */
export function depositMaxAmount(available: number, running: number, s: DepositSettings): number {
  const room = s.maxTotal ? s.maxTotal - running : available
  return Math.max(0, Math.min(available, room))
}

/** Text zur Inflation (Preisentwicklung, Geldmenge) */
export const DEPOSIT_SOURCE_LABEL: Record<DepositSource, string> = {
  index: 'Inflationsindex aus den Reglern',
  prices: 'Preisentwicklung im Shop',
  money: 'Geldmenge (Wachstum)',
  none: 'Keine Kopplung',
}
