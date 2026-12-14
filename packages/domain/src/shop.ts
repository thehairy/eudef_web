import { ARSENAL_CLASSES } from './arsenal.ts'
import type { RequestTerms } from './shop-requests.ts'

/*
 * Punkteshop, Paket 3: Katalog, Warenkorb und Bibliothek. Reine Regeln ohne Datenbank: Einstellungen, Produkttypen,
 * Prüfung eines Produkts, Sichtbarkeit und Kaufbarkeit (Saison), Prüfung des Warenkorbs (alles oder nichts), Rückgabe,
 * Erstattung beim Entfernen nach Besitzdauer und Abo-Laufzeiten. Preise sind ganze Credits.
 */

export const SHOP_SETTING = 'shop'

export const PRODUCT_TYPES = [
  { key: 'permanent', label: 'Dauerhaft' },
  { key: 'subscription', label: 'Abo' },
  { key: 'seasonal', label: 'Saisonal' },
  { key: 'custom', label: 'Individuell' },
  { key: 'service', label: 'Dienstleistung' },
] as const
export type ProductType = (typeof PRODUCT_TYPES)[number]['key']
export const PRODUCT_TYPE_KEYS = PRODUCT_TYPES.map(t => t.key) as [ProductType, ...ProductType[]]
export const productTypeLabel = (t: string) => PRODUCT_TYPES.find(x => x.key === t)?.label ?? t
/** Diese Typen gehen in den Warenkorb; Individuell und Dienstleistung laufen als Anfrage (Paket 4) */
export const CART_TYPES: readonly ProductType[] = ['permanent', 'subscription', 'seasonal']

export const ITEM_STATUSES = [
  { key: 'pending', label: 'Wartet auf Bestätigung' },
  { key: 'active', label: 'Aktiv' },
  { key: 'paused', label: 'Pausiert' },
  { key: 'expired', label: 'Abgelaufen' },
  { key: 'returned', label: 'Zurückgegeben' },
  { key: 'removed', label: 'Entfernt' },
  { key: 'rejected', label: 'Abgelehnt' },
  { key: 'unavailable', label: 'Nicht mehr erhältlich' },
] as const
export type ItemStatus = (typeof ITEM_STATUSES)[number]['key']
export const ITEM_STATUS_KEYS = ITEM_STATUSES.map(t => t.key) as [ItemStatus, ...ItemStatus[]]
export const itemStatusLabel = (s: string) => ITEM_STATUSES.find(x => x.key === s)?.label ?? s
/** Besitz, der zählt (Voraussetzung „besitzen“, kein zweiter Kauf) */
export const OWNED_STATUSES: readonly ItemStatus[] = ['pending', 'active', 'paused']
/** Schalter „Erledigtes ausblenden“ in der Bibliothek */
export const CLOSED_STATUSES: readonly ItemStatus[] = ['expired', 'returned', 'removed', 'rejected', 'unavailable']

export type WeaponScope = 'alle' | 'nur' | 'ausser'
/** Waffenklassen der alten Struktur; in der neuen kommen sie aus der Tabelle Waffenklassen (Server: weapon-classes.ts) */
export const WEAPON_POOLS: readonly string[] = ARSENAL_CLASSES.map(c => c.pool)

/* ------------------------------------------------------------------ Einstellungen */

/** Erstattung beim Entfernen oder Deaktivieren: bis `days` Tage Besitz `pct` Prozent, danach die nächste Stufe */
export interface RefundStep { days: number, pct: number }

export interface ShopSettings {
  /** Shop ab Rang (Rang-ID); null = Standard „Jäger“ */
  minRankId: number | null
  /** Kauf nur mit verknüpftem Steam-Konto (die Items landen per SteamID in der Arma-DB) */
  requireSteam: boolean
  /** Warenkorb-Erinnerung nach so vielen Stunden, einmal; 0 = aus */
  cartReminderHours: number
  /** Erinnerung vor Ablauf eines Abos (Tage); 0 = aus */
  renewNoticeDays: number
  /** Staffel für die Erstattung nach Besitzdauer (aufsteigend nach Tagen); danach 0 % */
  removalRefund: RefundStep[]
  /** Anfragen (Paket 4): Verhandlungsrunden, wenn das Produkt nichts eigenes festlegt */
  requestRounds: number
  /** Anfragen: Tage für eine Antwort, sonst abgelehnt */
  requestDeadlineDays: number
  /** Anfragen: Hinweis so viele Stunden vor Ablauf der Frist; 0 = aus */
  requestReminderHours: number
  /** Geschenke (Paket 5): Credits, die jemand je Kalendermonat verschenken darf; 0 = keine Grenze */
  giftCreditsMonthly: number
  /** Geschenke: Gebühr auf verschenkte Credits in Prozent (zahlt der Schenker; geht verloren) */
  giftFeePct: number
  /** Geschenke: unbeantwortet nach so vielen Tagen abgelehnt */
  giftExpiryDays: number
  /** Marktplatz (Paket 6): Gebühr in Prozent auf das, was der Anbieter bekommt (geht verloren) */
  marketFeePct: number
  /** Marktplatz: Höchstpreis je Angebot und je vereinbartem Preis */
  marketMaxPrice: number
  /** Marktplatz: was angeboten werden darf (Text für Anbieter und Prüfer) */
  marketRules: string
  /** Marktplatz: wer Streit klärt */
  marketMediator: MarketMediator
}

/** Wer auf dem Marktplatz Streit klärt: ein Recht oder nur Superuser */
export const MARKET_MEDIATORS = [
  { key: 'shop.purchases', label: 'Käufe bestätigen und erstatten' },
  { key: 'shop.services', label: 'Dienstleistungen verwalten' },
  { key: 'superuser', label: 'nur Superuser' },
] as const
export type MarketMediator = (typeof MARKET_MEDIATORS)[number]['key']
export const DEFAULT_MARKET_RULES = 'Nur Dienstleistungen für Arma 3, zum Beispiel Reskins, Missionsbau, Skripte oder Ausbildung. Kein Echtgeld, keine Inhalte Dritter ohne Erlaubnis.'

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  minRankId: null,
  requireSteam: true,
  cartReminderHours: 24,
  renewNoticeDays: 3,
  removalRefund: [{ days: 7, pct: 100 }, { days: 30, pct: 50 }, { days: 90, pct: 25 }],
  requestRounds: 3,
  requestDeadlineDays: 7,
  requestReminderHours: 24,
  giftCreditsMonthly: 500,
  giftFeePct: 0,
  giftExpiryDays: 14,
  marketFeePct: 10,
  marketMaxPrice: 1000,
  marketRules: DEFAULT_MARKET_RULES,
  marketMediator: 'shop.purchases',
}

const int = (v: unknown, d: number, min: number, max: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : d
  return Math.min(max, Math.max(min, n))
}

export function normalizeShopSettings(raw: unknown): ShopSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const steps = Array.isArray(r.removalRefund)
    ? r.removalRefund.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object').map(x => ({ days: int(x.days, 0, 0, 3650), pct: int(x.pct, 0, 0, 100) })).slice(0, 10)
    : DEFAULT_SHOP_SETTINGS.removalRefund
  return {
    minRankId: typeof r.minRankId === 'number' && r.minRankId > 0 ? r.minRankId : null,
    requireSteam: typeof r.requireSteam === 'boolean' ? r.requireSteam : DEFAULT_SHOP_SETTINGS.requireSteam,
    cartReminderHours: int(r.cartReminderHours, DEFAULT_SHOP_SETTINGS.cartReminderHours, 0, 24 * 30),
    renewNoticeDays: int(r.renewNoticeDays, DEFAULT_SHOP_SETTINGS.renewNoticeDays, 0, 60),
    removalRefund: [...steps].sort((a, b) => a.days - b.days),
    requestRounds: int(r.requestRounds, DEFAULT_SHOP_SETTINGS.requestRounds, 1, 20),
    requestDeadlineDays: int(r.requestDeadlineDays, DEFAULT_SHOP_SETTINGS.requestDeadlineDays, 1, 90),
    requestReminderHours: int(r.requestReminderHours, DEFAULT_SHOP_SETTINGS.requestReminderHours, 0, 24 * 14),
    giftCreditsMonthly: int(r.giftCreditsMonthly, DEFAULT_SHOP_SETTINGS.giftCreditsMonthly, 0, 1_000_000),
    giftFeePct: int(r.giftFeePct, DEFAULT_SHOP_SETTINGS.giftFeePct, 0, 100),
    giftExpiryDays: int(r.giftExpiryDays, DEFAULT_SHOP_SETTINGS.giftExpiryDays, 1, 90),
    marketFeePct: int(r.marketFeePct, DEFAULT_SHOP_SETTINGS.marketFeePct, 0, 100),
    marketMaxPrice: int(r.marketMaxPrice, DEFAULT_SHOP_SETTINGS.marketMaxPrice, 1, 1_000_000),
    marketRules: typeof r.marketRules === 'string' ? r.marketRules.trim().slice(0, 2000) : DEFAULT_SHOP_SETTINGS.marketRules,
    marketMediator: MARKET_MEDIATORS.some(m => m.key === r.marketMediator) ? r.marketMediator as MarketMediator : DEFAULT_SHOP_SETTINGS.marketMediator,
  }
}

/** Erstattung in Prozent nach Besitzdauer laut Staffel */
export function removalRefundPct(steps: readonly RefundStep[], ownedDays: number): number {
  for (const s of [...steps].sort((a, b) => a.days - b.days)) if (ownedDays <= s.days) return s.pct
  return 0
}

/* ------------------------------------------------------------------ Produkt */

export interface ProductDraft {
  name: string
  description: string
  type: ProductType
  tagIds: number[]
  classNames: string[]
  scope: WeaponScope
  scopeClasses: string[]
  alwaysAllowed: boolean
  price: number
  minPrice: number | null
  maxPrice: number | null
  limitPerMember: number | null
  stock: number | null
  requiresProductId: number | null
  requiresMode: 'own' | 'bought'
  confirm: boolean
  confirmDays: number
  returnable: boolean
  returnDays: number
  refundMode: 'pct' | 'fixed'
  refundValue: number
  periodDays: number | null
  /** Abo: weitere Laufzeiten mit Faktor (WUN-35); fehlt = keine */
  periodOptions?: PeriodOption[]
  trialDays: number
  trialOnce: boolean
  resumeMode: 'auto' | 'click'
  availableFrom: string | null
  availableTo: string | null
  hiddenOutside: boolean
  /** Individuelle Items und Dienstleistungen (Paket 4); fehlt = Standardwerte */
  terms?: RequestTerms
}

export const PRODUCT_LIMITS = { price: 1_000_000, classes: 30, className: 255, name: 128, description: 4000, days: 3650, tags: 20 } as const
/** Klassennamen wie im Arsenal: Buchstaben, Ziffern, Unterstrich, Punkt, Minus */
export const CLASS_NAME_RE = /^[\w.-]{1,255}$/

/** Prüfung vor dem Speichern; null = in Ordnung. `pools`: erlaubte Waffenklassen für die Limitierung */
export function productError(p: ProductDraft, pools: readonly string[] = WEAPON_POOLS): string | null {
  if (!p.name.trim()) return 'Bitte einen Namen angeben.'
  if (p.name.length > PRODUCT_LIMITS.name) return `Der Name ist zu lang (höchstens ${PRODUCT_LIMITS.name} Zeichen).`
  if (p.description.length > PRODUCT_LIMITS.description) return 'Die Beschreibung ist zu lang.'
  const priced = (v: number | null) => v == null || (Number.isInteger(v) && v >= 0 && v <= PRODUCT_LIMITS.price)
  if (!priced(p.price)) return 'Der Preis muss eine ganze Zahl ab 0 sein.'
  if (!priced(p.minPrice) || !priced(p.maxPrice)) return 'Mindest- und Höchstpreis müssen ganze Zahlen ab 0 sein.'
  if (p.minPrice != null && p.price < p.minPrice) return 'Der Preis liegt unter dem Mindestpreis.'
  if (p.maxPrice != null && p.price > p.maxPrice) return 'Der Preis liegt über dem Höchstpreis.'
  if (p.minPrice != null && p.maxPrice != null && p.minPrice > p.maxPrice) return 'Der Mindestpreis liegt über dem Höchstpreis.'
  const arma = p.type !== 'service'
  if (arma && p.type !== 'custom' && !p.classNames.length) return 'Mindestens einen Klassennamen angeben.'
  if (p.classNames.length > PRODUCT_LIMITS.classes) return `Höchstens ${PRODUCT_LIMITS.classes} Klassennamen.`
  const bad = p.classNames.find(c => !CLASS_NAME_RE.test(c))
  if (bad) return `„${bad}“ ist kein gültiger Klassenname (Buchstaben, Ziffern, _ . -).`
  const lower = p.classNames.map(c => c.toLowerCase())
  if (new Set(lower).size !== lower.length) return 'Ein Klassenname steht doppelt.'
  if (p.scope !== 'alle') {
    if (!p.scopeClasses.length) return 'Bitte mindestens eine Waffenklasse wählen.'
    const bad = p.scopeClasses.find(c => !pools.includes(c))
    if (bad) return `Unbekannte Waffenklasse „${bad}“.`
  }
  const pos = (v: number | null) => v == null || (Number.isInteger(v) && v >= 1 && v <= 1_000_000)
  if (!pos(p.limitPerMember)) return 'Die Kaufgrenze je Mitglied muss eine ganze Zahl ab 1 sein.'
  if (!pos(p.stock)) return 'Die Gesamtstückzahl muss eine ganze Zahl ab 1 sein.'
  const days = (v: number, min: number) => Number.isInteger(v) && v >= min && v <= PRODUCT_LIMITS.days
  if (p.confirm && !days(p.confirmDays, 1)) return 'Die Frist für die Bestätigung muss mindestens 1 Tag sein.'
  if (p.returnable) {
    if (!days(p.returnDays, 1)) return 'Die Rückgabefrist muss mindestens 1 Tag sein.'
    if (p.refundMode === 'pct' && (!Number.isInteger(p.refundValue) || p.refundValue < 0 || p.refundValue > 100)) return 'Die Erstattung in Prozent muss zwischen 0 und 100 liegen.'
    if (p.refundMode === 'fixed' && (!Number.isInteger(p.refundValue) || p.refundValue < 0 || p.refundValue > PRODUCT_LIMITS.price)) return 'Die feste Erstattung muss eine ganze Zahl ab 0 sein.'
  }
  if (p.type === 'subscription') {
    if (p.periodDays == null || !days(p.periodDays, 1)) return 'Ein Abo braucht eine Laufzeit von mindestens 1 Tag.'
    if (!days(p.trialDays, 0)) return 'Die Testphase muss 0 oder mehr Tage sein.'
    const err = periodOptionsError(p.periodOptions ?? [], p.periodDays, p.price)
    if (err) return err
  }
  if (p.type === 'seasonal') {
    if (!p.availableFrom || !p.availableTo) return 'Ein saisonales Produkt braucht ein Zeitfenster (von und bis).'
    if (p.availableFrom > p.availableTo) return 'Das Zeitfenster endet vor seinem Beginn.'
  }
  if (p.tagIds.length > PRODUCT_LIMITS.tags) return `Höchstens ${PRODUCT_LIMITS.tags} Tags.`
  return null
}

/* ------------------------------------------------------------------ Abo-Laufzeiten (WUN-35) */

/** Weitere Laufzeit eines Abos: Tage und Faktor in Prozent (negativ = günstiger je Tag, positiv = teurer) */
export interface PeriodOption { days: number, pct: number }
export const PERIOD_OPTION_LIMITS = { count: 8, pctMin: -90, pctMax: 500 } as const

/**
 * Preis einer Laufzeit: Hauptpreis anteilig nach Tagen, dann der Faktor, kaufmännisch auf ganze Credits gerundet.
 * Beispiel Hauptlaufzeit 180 Tage zu 180: 365 Tage −20 % = 292, 90 Tage +10 % = 99, 30 Tage +25 % = 38.
 */
export function termPrice(price: number, mainDays: number, days: number, pct: number): number {
  if (mainDays <= 0) return price
  return Math.max(0, Math.round((price * days * (100 + pct)) / (mainDays * 100)))
}

export interface SubscriptionTerm {
  days: number
  pct: number
  /** Listenpreis der Laufzeit */
  price: number
  /** Hauptlaufzeit: ihr Preis ist der Produktpreis */
  main: boolean
}

type TermSource = { type: string, price: number, periodDays: number | null, periodOptions?: readonly PeriodOption[] | null }

/** Alle Laufzeiten eines Abos, kürzeste zuerst; ohne Abo leer */
export function subscriptionTerms(p: TermSource): SubscriptionTerm[] {
  if (p.type !== 'subscription' || !p.periodDays) return []
  const main = p.periodDays
  const extra = (p.periodOptions ?? []).filter(o => o.days !== main)
    .map(o => ({ days: o.days, pct: o.pct, price: termPrice(p.price, main, o.days, o.pct), main: false }))
  return [{ days: main, pct: 0, price: p.price, main: true }, ...extra].sort((a, b) => a.days - b.days)
}

/**
 * Produkt mit gewählter Laufzeit: Preis, Tage und Mindestpreis (im selben Verhältnis wie der Preis) der Laufzeit.
 * Unbekannte oder keine Laufzeit = Hauptlaufzeit; so laufen Warenkorb, Kauf und Verlängerung mit demselben Code.
 */
export function applyTerm<P extends TermSource & { minPrice: number | null }>(p: P, days: number | null | undefined): P & { onlyPct: boolean } {
  const t = days == null ? undefined : subscriptionTerms(p).find(x => x.days === days && !x.main)
  if (!t) return { ...p, onlyPct: false }
  const minPrice = p.minPrice == null || p.price <= 0 ? p.minPrice : Math.min(t.price, Math.round((p.minPrice * t.price) / p.price))
  return { ...p, price: t.price, minPrice, periodDays: t.days, onlyPct: true }
}

export function periodOptionsError(options: readonly PeriodOption[], mainDays: number, price: number): string | null {
  if (options.length > PERIOD_OPTION_LIMITS.count) return `Höchstens ${PERIOD_OPTION_LIMITS.count} weitere Laufzeiten.`
  const seen = new Set<number>([mainDays])
  for (const o of options) {
    if (!Number.isInteger(o.days) || o.days < 1 || o.days > PRODUCT_LIMITS.days) return 'Eine Laufzeit muss zwischen 1 und 3650 Tagen liegen.'
    if (seen.has(o.days)) return o.days === mainDays ? 'Eine weitere Laufzeit hat dieselben Tage wie die Hauptlaufzeit.' : `Die Laufzeit ${o.days} Tage steht doppelt.`
    seen.add(o.days)
    if (!Number.isInteger(o.pct) || o.pct < PERIOD_OPTION_LIMITS.pctMin || o.pct > PERIOD_OPTION_LIMITS.pctMax) return `Der Faktor muss eine ganze Zahl zwischen ${PERIOD_OPTION_LIMITS.pctMin} und +${PERIOD_OPTION_LIMITS.pctMax} % sein.`
    if (termPrice(price, mainDays, o.days, o.pct) > PRODUCT_LIMITS.price) return 'Der Preis einer Laufzeit wird zu hoch.'
  }
  return null
}

export type SeasonState = 'always' | 'before' | 'open' | 'after'

/** Saison eines Produkts; Grenzen sind Tage (YYYY-MM-DD) in Berlin, `today` ebenso, beide eingeschlossen */
export function seasonState(p: { type: string, availableFrom: string | null, availableTo: string | null }, today: string): SeasonState {
  if (p.type !== 'seasonal' || !p.availableFrom || !p.availableTo) return 'always'
  if (today < p.availableFrom) return 'before'
  if (today > p.availableTo) return 'after'
  return 'open'
}

/**
 * Im Shop zu sehen? Deaktivierte nie, saisonale außerhalb des Fensters je nach Einstellung, Marktplatz-Angebote nur
 * freigegeben und solange es den Anbieter gibt
 */
export function productVisible(p: { status: string, type: string, availableFrom: string | null, availableTo: string | null, hiddenOutside: boolean, marketStatus?: string | null, sellerId?: number | null }, today: string): boolean {
  if (p.status !== 'active') return false
  if (p.marketStatus != null && (p.marketStatus !== 'approved' || p.sellerId == null)) return false
  const st = seasonState(p, today)
  return st === 'always' || st === 'open' || !p.hiddenOutside
}

/** „ab 01.12. erhältlich“ / „bis 06.01. erhältlich“ */
export function seasonText(p: { type: string, availableFrom: string | null, availableTo: string | null }, today: string): string | null {
  const st = seasonState(p, today)
  const d = (v: string) => `${v.slice(8, 10)}.${v.slice(5, 7)}.`
  if (st === 'before') return `ab ${d(p.availableFrom!)} erhältlich`
  if (st === 'open') return `bis ${d(p.availableTo!)} erhältlich`
  if (st === 'after') return 'nicht mehr erhältlich'
  return null
}

/* ------------------------------------------------------------------ Warenkorb prüfen */

export interface CheckoutProduct {
  id: number
  name: string
  type: string
  status: string
  price: number
  limitPerMember: number | null
  stock: number | null
  sold: number
  requiresProductId: number | null
  requiresMode: 'own' | 'bought'
  availableFrom: string | null
  availableTo: string | null
  periodDays: number | null
  trialDays: number
  trialOnce: boolean
}

export interface CheckoutContext {
  today: string
  /** Shop ab Rang erreicht */
  rankOk: boolean
  steamOk: boolean
  /** Credits-Konto vorhanden */
  account: boolean
  balance: number
  available: number
  /** Bisherige Items der Person: Produkt und Stand */
  items: readonly { productId: number, status: string, trial: boolean }[]
  /** Namen für Voraussetzungen */
  productName: (id: number) => string
  /** Preis nach Events, Aktionen und Gutschein je Produkt (Paket 5); fehlt = Listenpreis. Die Testphase bleibt 0. */
  prices?: Readonly<Record<number, number>>
}

export interface CheckoutLine {
  productId: number
  /** Zu zahlen (0 in der Testphase) */
  price: number
  trialDays: number
}

export interface CheckoutCheck {
  ok: boolean
  /** Fehler für den ganzen Korb */
  errors: string[]
  /** Fehler je Produkt */
  productErrors: Record<number, string>
  lines: CheckoutLine[]
  total: number
}

/** Bekommt die Person beim Kauf eines Abos die Testphase? */
export function trialApplies(p: Pick<CheckoutProduct, 'id' | 'type' | 'trialDays' | 'trialOnce'>, items: CheckoutContext['items']): boolean {
  if (p.type !== 'subscription' || p.trialDays <= 0) return false
  return !p.trialOnce || !items.some(i => i.productId === p.id && i.trial)
}

/**
 * Prüft den ganzen Warenkorb (alles oder nichts): Shop-Rang, Steam, Konto nicht im Minus, Produkt aktiv und in der Saison,
 * nicht schon im Besitz, Kaufgrenzen (je Mitglied, Gesamtstückzahl), Voraussetzungen und genug verfügbare Credits.
 */
export function checkCheckout(products: readonly CheckoutProduct[], ctx: CheckoutContext): CheckoutCheck {
  const errors: string[] = []
  const productErrors: Record<number, string> = {}
  if (!products.length) errors.push('Der Warenkorb ist leer.')
  if (!ctx.rankOk) errors.push('Den Shop kannst du erst ab dem eingestellten Rang nutzen.')
  if (!ctx.steamOk) errors.push('Bitte zuerst dein Steam-Konto im Profil verknüpfen, damit die Items im Arsenal ankommen.')
  if (!ctx.account) errors.push('Du hast noch kein Credits-Konto.')
  else if (ctx.balance < 0) errors.push('Dein Konto ist im Minus. Solange kannst du nichts kaufen.')
  const lines: CheckoutLine[] = []
  for (const p of products) {
    const fail = (msg: string) => {
      productErrors[p.id] ??= msg
    }
    if (p.status !== 'active') fail('Nicht mehr erhältlich.')
    if (!CART_TYPES.includes(p.type as ProductType)) fail('Dieses Produkt läuft als Anfrage, nicht über den Warenkorb.')
    const st = seasonState(p, ctx.today)
    if (st === 'before') fail(seasonText(p, ctx.today) ?? 'Noch nicht erhältlich.')
    if (st === 'after') fail('Nicht mehr erhältlich.')
    const mine = ctx.items.filter(i => i.productId === p.id)
    if (mine.some(i => OWNED_STATUSES.includes(i.status as ItemStatus))) fail(p.type === 'subscription' ? 'Du hast dieses Abo schon. Verlängern geht in der Bibliothek.' : 'Du besitzt das schon.')
    const counted = mine.filter(i => i.status !== 'rejected').length
    if (p.limitPerMember != null && counted >= p.limitPerMember) fail(`Höchstens ${p.limitPerMember}× je Mitglied.`)
    if (p.stock != null && p.sold >= p.stock) fail('Ausverkauft.')
    if (p.requiresProductId != null) {
      const req = ctx.items.filter(i => i.productId === p.requiresProductId)
      const has = p.requiresMode === 'own' ? req.some(i => i.status === 'active' || i.status === 'paused') : req.some(i => i.status !== 'rejected' && i.status !== 'pending')
      if (!has) fail(`Voraussetzung: „${ctx.productName(p.requiresProductId)}“ ${p.requiresMode === 'own' ? 'besitzen' : 'schon einmal gekauft haben'}.`)
    }
    const trial = trialApplies(p, ctx.items)
    lines.push({ productId: p.id, price: trial ? 0 : (ctx.prices?.[p.id] ?? p.price), trialDays: trial ? p.trialDays : 0 })
  }
  const total = lines.reduce((a, l) => a + l.price, 0)
  if (ctx.account && ctx.balance >= 0 && total > ctx.available) errors.push(`Nicht genug verfügbare Credits: ${total.toLocaleString('de-DE')} nötig, ${ctx.available.toLocaleString('de-DE')} verfügbar.`)
  return { ok: !errors.length && !Object.keys(productErrors).length, errors, productErrors, lines, total }
}

/* ------------------------------------------------------------------ Rückgabe und Abo */

const DAY = 86_400_000

/** Ganze Tage Besitz (angefangene zählen als voller Tag nicht: 23 h = 0 Tage) */
export const ownedDays = (since: Date, now: Date) => Math.max(0, Math.floor((now.getTime() - since.getTime()) / DAY))

/**
 * Erstattung bei Rückgabe durch das Mitglied; null = nicht (mehr) möglich. Nur aktive oder pausierte Items, binnen der
 * Frist ab Kauf, höchstens der gezahlte Preis.
 */
export function returnRefund(
  item: { status: string, price: number, startedAt: Date },
  product: { returnable: boolean, returnDays: number, refundMode: 'pct' | 'fixed', refundValue: number },
  now: Date,
): number | null {
  if (!product.returnable || (item.status !== 'active' && item.status !== 'paused')) return null
  if (now.getTime() - item.startedAt.getTime() > product.returnDays * DAY) return null
  const amount = product.refundMode === 'pct' ? Math.round((item.price * product.refundValue) / 100) : product.refundValue
  return Math.max(0, Math.min(item.price, amount))
}

/** Ende einer Laufzeit: `from` + Tage */
export const plusDays = (from: Date, days: number) => new Date(from.getTime() + days * DAY)

/** Preis als Text mit Abo-Laufzeit: „120 Credits / 30 Tage“ */
export function priceText(p: { price: number, type: string, periodDays: number | null }, currency = 'Credits'): string {
  const base = `${p.price.toLocaleString('de-DE')} ${currency}`
  return p.type === 'subscription' && p.periodDays ? `${base} / ${p.periodDays} ${p.periodDays === 1 ? 'Tag' : 'Tage'}` : base
}

/** Waffenklassen-Beschränkung als Text */
export function scopeText(scope: WeaponScope, classes: readonly string[]): string {
  if (scope === 'alle' || !classes.length) return 'in allen Waffenklassen'
  return scope === 'nur' ? `nur in ${classes.join(', ')}` : `in allen außer ${classes.join(', ')}`
}
