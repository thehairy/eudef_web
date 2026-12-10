import { median } from './credit-rules.ts'
import { roundCredits } from './credits.ts'
import { berlinDate } from './time.ts'

/*
 * Punkteshop, Paket 6: Regler (nur Superuser). Reine Regeln ohne Datenbank: Verfall über einem Freibetrag, Zinsen,
 * Inflationsindex mit einem festen Bezugs-Item, Preisautomatik innerhalb von Mindest- und Höchstpreis, Vorschläge fürs
 * Panel und Kennzahlen der erweiterten Statistik. Verfall und Zinsen laufen einmal im Monat (Monatsabschluss) auf das
 * verfügbare Guthaben (Kontostand minus Vormerkungen). Die Gebühren für Geschenke und Marktplatz stehen in den
 * Shop-Einstellungen (shop.ts) und werden im Panel nur mit angezeigt.
 */

export const REGULATORS_SETTING = 'credits.regulators'

export interface DecayRule {
  enabled: boolean
  /** Eingeschaltet seit (ISO); gilt ab dem ersten Monat, der danach endet */
  since: string | null
  /** Prozent im Monat auf das verfügbare Guthaben über dem Freibetrag (eine Nachkommastelle) */
  pct: number
  /** Freibetrag: bis hier verfällt nichts */
  allowance: number
}

export interface InterestRule {
  enabled: boolean
  /** Eingeschaltet seit (ISO); gilt ab dem ersten Monat, der danach endet */
  since: string | null
  /** Prozent im Monat auf das verfügbare Guthaben (eine Nachkommastelle) */
  pct: number
  /** Nur bis zu diesem Guthaben verzinst; 0 = alles */
  maxBalance: number
  /** Höchstens so viel je Konto und Monat; 0 = keine Grenze */
  cap: number
}

/** Stand bei der Basis (Index 100): Umlauf je Konto und Preis des Bezugs-Items */
export interface IndexBase {
  at: string
  perAccount: number
  price: number
}

export interface IndexRule {
  /** Bezugs-Item: ein Produkt aus dem Katalog (kein Marktplatz-Angebot, nicht selbst automatisch bepreist) */
  productId: number | null
  base: IndexBase | null
}

export interface AutoPriceRule {
  enabled: boolean
  /** Höchstens so viel Prozent Änderung je Monat; 0 = keine Grenze */
  maxStepPct: number
  /** Auf so viele Credits runden (bei Preisen unter dem Zehnfachen auf 1) */
  roundTo: number
}

export interface RegulatorSettings {
  decay: DecayRule
  interest: InterestRule
  index: IndexRule
  autoPrice: AutoPriceRule
}

export const DEFAULT_REGULATOR_SETTINGS: RegulatorSettings = {
  decay: { enabled: false, since: null, pct: 2, allowance: 1000 },
  interest: { enabled: false, since: null, pct: 1, maxBalance: 500, cap: 10 },
  index: { productId: null, base: null },
  autoPrice: { enabled: false, maxStepPct: 10, roundTo: 5 },
}

export const REGULATOR_LIMITS = { pct: 50, amount: 1_000_000, step: 100, roundTo: 1000 } as const

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {})
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(',', '.')) : Number.NaN)
const int = (v: unknown, d: number, min: number, max: number) => {
  const n = num(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d
}
/** Prozent mit einer Nachkommastelle */
const pct = (v: unknown, d: number, max: number = REGULATOR_LIMITS.pct) => {
  const n = num(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n * 10) / 10)) : d
}
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
const iso = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null)

export function normalizeRegulatorSettings(raw: unknown): RegulatorSettings {
  const o = obj(raw)
  const d = DEFAULT_REGULATOR_SETTINGS
  const dec = obj(o.decay)
  const int_ = obj(o.interest)
  const idx = obj(o.index)
  const base = obj(idx.base)
  const auto = obj(o.autoPrice)
  const productId = typeof idx.productId === 'number' && Number.isInteger(idx.productId) && idx.productId > 0 ? idx.productId : null
  const per = num(base.perAccount)
  const price = num(base.price)
  return {
    decay: {
      enabled: bool(dec.enabled, d.decay.enabled),
      since: bool(dec.enabled, false) ? iso(dec.since) : null,
      pct: pct(dec.pct, d.decay.pct),
      allowance: int(dec.allowance, d.decay.allowance, 0, REGULATOR_LIMITS.amount),
    },
    interest: {
      enabled: bool(int_.enabled, d.interest.enabled),
      since: bool(int_.enabled, false) ? iso(int_.since) : null,
      pct: pct(int_.pct, d.interest.pct),
      maxBalance: int(int_.maxBalance, d.interest.maxBalance, 0, REGULATOR_LIMITS.amount),
      cap: int(int_.cap, d.interest.cap, 0, REGULATOR_LIMITS.amount),
    },
    index: {
      productId,
      base: productId && typeof base.at === 'string' && Number.isFinite(per) && per > 0 && Number.isFinite(price) && price > 0
        ? { at: base.at, perAccount: Math.round(per * 10) / 10, price: Math.round(price) }
        : null,
    },
    autoPrice: {
      enabled: bool(auto.enabled, d.autoPrice.enabled),
      maxStepPct: int(auto.maxStepPct, d.autoPrice.maxStepPct, 0, REGULATOR_LIMITS.step),
      roundTo: int(auto.roundTo, d.autoPrice.roundTo, 1, REGULATOR_LIMITS.roundTo),
    },
  }
}

/** Prüfung vor dem Speichern; null = in Ordnung */
export function regulatorError(s: RegulatorSettings): string | null {
  if (s.decay.enabled && s.decay.pct <= 0) return 'Verfall: Bitte einen Prozentsatz über 0 angeben.'
  if (s.interest.enabled && s.interest.pct <= 0) return 'Zinsen: Bitte einen Prozentsatz über 0 angeben.'
  if (s.autoPrice.enabled && !s.index.productId) return 'Die Preisautomatik braucht ein Bezugs-Item für den Inflationsindex.'
  return null
}

/* ------------------------------------------------------------------ Verfall und Zinsen */

/** Gilt die Regel für diesen Monat? Nur wenn sie vor dessen Ende eingeschaltet wurde (`end` = Monatsende) */
export function ruleAppliesTo(r: { enabled: boolean, since: string | null }, end: Date): boolean {
  return r.enabled && (!r.since || Date.parse(r.since) < end.getTime())
}

/** Verfall im Monat: Prozent auf das verfügbare Guthaben über dem Freibetrag (kaufmännisch gerundet) */
export function decayAmount(available: number, r: DecayRule): number {
  if (!r.enabled || r.pct <= 0) return 0
  const over = available - r.allowance
  if (over <= 0) return 0
  return Math.min(over, roundCredits((over * r.pct) / 100))
}

/** Zinsen im Monat: Prozent auf das verfügbare Guthaben (bis zur Obergrenze), höchstens `cap` */
export function interestAmount(available: number, r: InterestRule): number {
  if (!r.enabled || r.pct <= 0 || available <= 0) return 0
  const base = r.maxBalance > 0 ? Math.min(available, r.maxBalance) : available
  const v = roundCredits((base * r.pct) / 100)
  return r.cap > 0 ? Math.min(v, r.cap) : v
}

/** Der zuletzt abgeschlossene Kalendermonat (Berlin) als „YYYY-MM“ */
export function lastClosedMonth(now: Date): string {
  const [y, m] = berlinDate(now).split('-').map(Number) as [number, number]
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

/** Der erste Tag des laufenden Monats in Berlin plus einem Monat = nächster Monatsabschluss, „YYYY-MM-01“ */
export function nextClosingDay(now: Date): string {
  const [y, m] = berlinDate(now).split('-').map(Number) as [number, number]
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
}

/* ------------------------------------------------------------------ Inflationsindex */

/** Kaufkraft: so oft lässt sich das Bezugs-Item vom Umlauf je Konto kaufen */
export function purchasingPower(perAccount: number, price: number): number | null {
  return price > 0 ? Math.round((perAccount / price) * 100) / 100 : null
}

/**
 * Inflationsindex: Kaufkraft heute gegen die Kaufkraft bei der Basis, 100 = wie bei der Basis. Über 100 heißt: Je Konto
 * liegen mehr Credits im Verhältnis zum Preis des Bezugs-Items, die Credits sind also weniger wert (Inflation).
 */
export function creditIndex(now: { perAccount: number, price: number }, base: IndexBase | null): number | null {
  if (!base || base.perAccount <= 0 || base.price <= 0 || now.price <= 0) return null
  const v = ((now.perAccount / now.price) / (base.perAccount / base.price)) * 100
  return Math.max(0, Math.round(v * 10) / 10)
}

export const indexToBp = (index: number) => Math.round(index * 100)
export const bpToIndex = (bp: number) => Math.round(bp) / 100

/* ------------------------------------------------------------------ Preisautomatik */

export interface AutoPriceInput {
  price: number
  minPrice: number | null
  maxPrice: number | null
  basePrice: number | null
  /** Index beim Einschalten (nicht × 100) */
  baseIndex: number | null
}

/**
 * Neuer Preis nach der Preisautomatik: Ausgangspreis × Index heute / Index beim Einschalten, je Monat höchstens um
 * `maxStepPct` vom jetzigen Preis entfernt, gerundet und immer zwischen Mindest- und Höchstpreis. Ohne beide Grenzen
 * oder ohne Ausgangswerte bleibt der Preis.
 */
export function autoPriceFor(p: AutoPriceInput, index: number | null, r: AutoPriceRule): number {
  if (!r.enabled || index == null || index <= 0 || p.minPrice == null || p.maxPrice == null || !p.basePrice || !p.baseIndex) return p.price
  let target = (p.basePrice * index) / p.baseIndex
  if (r.maxStepPct > 0) {
    const step = r.maxStepPct / 100
    target = Math.min(p.price * (1 + step), Math.max(p.price * (1 - step), target))
  }
  const unit = p.price >= r.roundTo * 10 ? r.roundTo : 1
  const next = Math.round(target / unit) * unit
  return Math.min(p.maxPrice, Math.max(p.minPrice, next))
}

/** Preisautomatik nur mit Mindest- und Höchstpreis */
export function autoPriceError(p: { minPrice: number | null, maxPrice: number | null, market: boolean, reference: boolean }): string | null {
  if (p.market) return 'Marktplatz-Angebote bepreist ihr Anbieter.'
  if (p.reference) return 'Das Bezugs-Item des Inflationsindex bleibt fest, sonst misst der Index sich selbst.'
  if (p.minPrice == null || p.maxPrice == null) return 'Die Preisautomatik braucht einen Mindest- und einen Höchstpreis am Produkt.'
  return null
}

/* ------------------------------------------------------------------ Kennzahlen */

/** Anteil der reichsten `frac` (Standard 10 %) der Konten am positiven Umlauf, 0–1 */
export function topShare(values: readonly number[], frac = 0.1): number {
  const pos = values.filter(v => v > 0).sort((a, b) => b - a)
  const sum = pos.reduce((a, b) => a + b, 0)
  if (!values.length || sum <= 0) return 0
  const n = Math.max(1, Math.ceil(values.length * frac))
  return Math.round((pos.slice(0, n).reduce((a, b) => a + b, 0) / sum) * 1000) / 1000
}

/** Gini-Koeffizient der Kontostände (negative zählen als 0): 0 = alle gleich, 1 = einer hat alles */
export function gini(values: readonly number[]): number {
  const v = values.map(x => Math.max(0, x)).sort((a, b) => a - b)
  const n = v.length
  const sum = v.reduce((a, b) => a + b, 0)
  if (n < 2 || sum <= 0) return 0
  let acc = 0
  for (let i = 0; i < n; i++) acc += (2 * (i + 1) - n - 1) * v[i]!
  return Math.round((acc / (n * sum)) * 1000) / 1000
}

export const BALANCE_BUCKETS = [
  { label: 'im Minus', from: Number.NEGATIVE_INFINITY, to: -1 },
  { label: '0', from: 0, to: 0 },
  { label: '1–99', from: 1, to: 99 },
  { label: '100–249', from: 100, to: 249 },
  { label: '250–499', from: 250, to: 499 },
  { label: '500–999', from: 500, to: 999 },
  { label: '1.000–2.499', from: 1000, to: 2499 },
  { label: 'ab 2.500', from: 2500, to: Number.POSITIVE_INFINITY },
] as const

/** Verteilung der Kontostände auf feste Stufen */
export function balanceBuckets(values: readonly number[]): { label: string, n: number }[] {
  return BALANCE_BUCKETS.map(b => ({ label: b.label, n: values.filter(v => v >= b.from && v <= b.to).length }))
}

/* ------------------------------------------------------------------ Vorschläge */

export interface SuggestionProduct {
  id: number
  name: string
  price: number
  minPrice: number | null
  maxPrice: number | null
  autoPrice: boolean
  /** Tage seit dem Anlegen */
  ageDays: number
  /** Käufe in den letzten 90 Tagen */
  sold90: number
  /** Tage seit der letzten Preisänderung; null = nie */
  changedDays?: number | null
}

export interface SuggestionInput {
  currency: string
  settings: RegulatorSettings
  index: number | null
  accounts: number
  median: number
  /** Zu- und Abfluss der letzten 90 Tage */
  inflow: number
  outflow: number
  /** Anteil der reichsten 10 % am Umlauf, 0–1 */
  top10Share: number
  products: SuggestionProduct[]
}

export type RegulatorTarget = 'decay' | 'interest' | 'fees' | 'index' | 'autoPrice'

export interface RegulatorSuggestion {
  key: string
  level: 'info' | 'warn'
  title: string
  text: string
  /** Wo im Panel man es ändert */
  target?: RegulatorTarget
  /** Preisvorschlag zum Übernehmen */
  productId?: number
  price?: number
}

const fmt = (n: number) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(n)
/** Glatter Preis: ab 50 auf 5, darunter auf 1 */
const nice = (x: number) => (x >= 50 ? Math.round(x / 5) * 5 : Math.round(x))

/** Höchstens so viele Preisvorschläge auf einmal */
export const MAX_PRICE_SUGGESTIONS = 8

/**
 * Vorschläge im Regler-Panel. Sie ändern nichts von selbst: Preisvorschläge lassen sich übernehmen, alles andere zeigt
 * auf den passenden Regler. Schwellen: Index ab 115 bzw. bis 85, Senken unter 50 % der Quellen, reichste 10 % ab 50 %,
 * Produkte ab 60 Tagen ohne Kauf in 90 Tagen (−20 %) oder mit dem Dreifachen des mittleren Absatzes (+10 %); nach einer
 * Preisänderung hat ein Produkt 30 Tage Ruhe.
 */
export function regulatorSuggestions(x: SuggestionInput): RegulatorSuggestion[] {
  const out: RegulatorSuggestion[] = []
  const s = x.settings
  const cur = x.currency
  if (!s.index.productId && x.accounts > 0) {
    out.push({
      key: 'index-missing', level: 'info', target: 'index', title: 'Bezugs-Item wählen',
      text: 'Ohne Bezugs-Item gibt es keinen Inflationsindex und keine Preisautomatik. Nimm ein Produkt, dessen Preis fest bleiben soll, zum Beispiel ein beliebtes Standard-Item.',
    })
  }
  if (x.index != null && x.index >= 115) {
    out.push({
      key: 'index-high', level: 'warn', target: s.decay.enabled ? 'autoPrice' : 'decay', title: `${cur} verlieren an Wert (Index ${fmt(x.index)})`,
      text: `Je Konto lässt sich ${fmt(x.index - 100)} % mehr vom Bezugs-Item kaufen als zur Basis. Gegenmittel: ${s.decay.enabled ? 'Verfall erhöhen' : 'Verfall einschalten'}, Gebühren anheben oder die Preisautomatik einschalten.`,
    })
  }
  else if (x.index != null && x.index <= 85) {
    out.push({
      key: 'index-low', level: 'info', target: 'interest', title: `${cur} werden knapp (Index ${fmt(x.index)})`,
      text: `Je Konto lässt sich ${fmt(100 - x.index)} % weniger vom Bezugs-Item kaufen als zur Basis. Gegenmittel: Zinsen einschalten, höhere Sätze unter Regeln oder Preise senken.`,
    })
  }
  if (x.inflow >= 100 && x.outflow < x.inflow * 0.5) {
    out.push({
      key: 'flow-sinks', level: 'warn', target: 'fees', title: 'Kaum Senken',
      text: `In den letzten 90 Tagen kamen ${fmt(x.inflow)} ${cur} dazu, aber nur ${fmt(x.outflow)} gingen raus (${fmt(Math.round((x.outflow / x.inflow) * 100))} %). Der Umlauf wächst. Mehr Senken: Verfall, Geschenk- und Marktplatzgebühr, Slot-Gebühr oder neue Produkte.`,
    })
  }
  else if (x.outflow >= 100 && x.outflow > x.inflow * 1.5) {
    out.push({
      key: 'flow-sources', level: 'info', target: 'interest', title: 'Mehr raus als rein',
      text: `In den letzten 90 Tagen gingen ${fmt(x.outflow)} ${cur} raus, aber nur ${fmt(x.inflow)} kamen dazu. Der Umlauf schrumpft. Mehr Quellen: höhere Sätze, Meilensteine, Zinsen oder ein globales Event.`,
    })
  }
  if (x.accounts >= 10 && x.top10Share >= 0.5 && !s.decay.enabled) {
    const allowance = Math.max(100, Math.round((Math.max(x.median, 0) * 3) / 50) * 50)
    out.push({
      key: 'hoarding', level: 'info', target: 'decay', title: 'Wenige halten viel',
      text: `Die reichsten 10 % der Konten halten ${fmt(Math.round(x.top10Share * 100))} % aller ${cur}. Ein Verfall über einem Freibetrag von etwa ${fmt(allowance)} (dreifacher Median) trifft nur sie.`,
    })
  }
  if (s.decay.enabled && s.interest.enabled && (s.interest.maxBalance === 0 || s.interest.maxBalance > s.decay.allowance)) {
    out.push({
      key: 'overlap', level: 'info', target: 'interest', title: 'Zinsen und Verfall überschneiden sich',
      text: `Guthaben über dem Freibetrag von ${fmt(s.decay.allowance)} bekommt Zinsen und verfällt zugleich. Üblich: Zinsen nur bis zum Freibetrag.`,
    })
  }
  const sold = x.products.filter(p => p.sold90 > 0).map(p => p.sold90)
  const mid = median(sold)
  const prices: RegulatorSuggestion[] = []
  for (const p of x.products) {
    if (p.autoPrice || p.ageDays < 60 || p.id === s.index.productId || (p.changedDays != null && p.changedDays < 30)) continue
    if (p.sold90 === 0 && p.price > 0 && (p.minPrice == null || p.price > p.minPrice)) {
      const price = Math.max(p.minPrice ?? 0, nice(p.price * 0.8))
      if (price < p.price) {
        prices.push({
          key: `price-${p.id}`, level: 'info', productId: p.id, price, title: `„${p.name}“ verkauft sich nicht`,
          text: `Seit 90 Tagen kein Kauf. Vorschlag: Preis von ${fmt(p.price)} auf ${fmt(price)} senken${p.minPrice != null ? ` (Mindestpreis ${fmt(p.minPrice)})` : ''}.`,
        })
      }
    }
    else if (sold.length >= 3 && p.sold90 >= Math.max(5, mid * 3) && (p.maxPrice == null || p.price < p.maxPrice)) {
      const price = Math.min(p.maxPrice ?? Number.POSITIVE_INFINITY, Math.max(p.price + 1, nice(p.price * 1.1)))
      if (price > p.price) {
        prices.push({
          key: `price-${p.id}`, level: 'info', productId: p.id, price, title: `„${p.name}“ ist sehr gefragt`,
          text: `${fmt(p.sold90)} Käufe in 90 Tagen, das Dreifache des Üblichen (${fmt(mid)}). Vorschlag: Preis von ${fmt(p.price)} auf ${fmt(price)} anheben${p.maxPrice != null ? ` (Höchstpreis ${fmt(p.maxPrice)})` : ''}.`,
        })
      }
    }
  }
  return [...out, ...prices.slice(0, MAX_PRICE_SUGGESTIONS)]
}
