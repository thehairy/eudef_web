import { WEAPON_POOLS, type WeaponScope } from './shop.ts'

/*
 * Punkteshop, Paket 4: Anfragen. Zwei Arten mit gemeinsamem Ablauf (Status, wer am Zug ist, Runden, Frist, Verlauf):
 *
 * Individuelles Item (custom): Festpreis, vorgemerkt bis zur Freischaltung. Der Käufer nennt Name, Klassenname und
 * Beschreibung; ein Prüfer schaltet frei, lehnt ab (optional mit Ablehnungsgebühr) oder schlägt eine Limitierung auf
 * Waffenklassen vor. Der Käufer nimmt sie an (= Freischaltung) oder lehnt mit Gegenvorschlag ab (neue Runde).
 *
 * Dienstleistung (service): Anfragegebühr sofort, nicht erstattet. Der Anbieter macht immer das erste Angebot (Preis,
 * geschätzte Zeit, Kommentar); der Käufer stimmt zu (Preis wird abgebucht), macht einen Gegenvorschlag oder storniert.
 * „Weitere Infos benötigt“ sperrt das Zustimmen, bis der Käufer antwortet; die Frist läuft weiter. Danach In Planung,
 * In Arbeit, Prerelease, Abgeschlossen. Storno durch den Käufer: in Planung X % zurück, danach nichts; durch den Anbieter:
 * alles inklusive Anfragegebühr.
 */

export const REQUEST_KINDS = ['custom', 'service'] as const
export type RequestKind = (typeof REQUEST_KINDS)[number]

export const REQUEST_STATUSES = ['open', 'planning', 'working', 'prerelease', 'done', 'rejected', 'cancelled'] as const
export type RequestStatus = (typeof REQUEST_STATUSES)[number]
export const CLOSED_REQUEST_STATUSES: readonly RequestStatus[] = ['done', 'rejected', 'cancelled']
export type RequestTurn = 'buyer' | 'provider'
export type RequestRole = 'buyer' | 'provider'
export type RequestPriority = 'normal' | 'high' | 'low'

export interface RequestState {
  kind: RequestKind
  status: RequestStatus
  turn: RequestTurn
  infoRequested: boolean
  /** Dienstleistung: Hat der Anbieter schon ein Angebot gemacht? */
  hasOffer: boolean
  /** Marktplatz (Paket 6): Anbieter ist ein Mitglied, das Geld liegt bis zum Abschluss beim Portal */
  market?: boolean
  /** Marktplatz: offener Streit, gemeldet von Käufer oder Anbieter */
  dispute?: RequestRole | null
}

/** Anzeige des Stands, je Art und wer am Zug ist */
export function requestStatusLabel(r: Pick<RequestState, 'kind' | 'status' | 'turn' | 'infoRequested' | 'hasOffer' | 'dispute'>): string {
  if (r.dispute && !CLOSED_REQUEST_STATUSES.includes(r.status)) return 'Streitfall'
  if (r.status === 'open') {
    if (r.kind === 'custom') return r.turn === 'provider' ? 'In Prüfung' : 'Limitierung vorgeschlagen'
    if (r.infoRequested) return 'Weitere Infos benötigt'
    if (!r.hasOffer) return 'Angefragt'
    return r.turn === 'buyer' ? 'Angebot liegt vor' : 'Gegenvorschlag'
  }
  const map: Record<RequestStatus, string> = {
    open: '', planning: 'In Planung', working: 'In Arbeit', prerelease: 'Prerelease',
    done: r.kind === 'custom' ? 'Freigeschaltet' : 'Abgeschlossen', rejected: 'Abgelehnt', cancelled: 'Storniert',
  }
  return map[r.status]
}

export const REQUEST_ACTIONS = [
  'comment', 'cancel', 'take',
  // individuelles Item
  'unlock', 'limit', 'reject', 'accept', 'decline',
  // Dienstleistung
  'offer', 'info', 'answer', 'counter', 'agree', 'steps', 'start', 'prerelease', 'complete',
  // Marktplatz: Streit melden bzw. selbst zurückziehen
  'dispute', 'undispute',
] as const
export type RequestAction = (typeof REQUEST_ACTIONS)[number]

/** Knopftexte je Schritt (Rolle entscheidet bei „ablehnen“) */
export function requestActionLabel(a: RequestAction, kind: RequestKind): string {
  const map: Record<RequestAction, string> = {
    comment: 'Kommentieren', cancel: 'Stornieren', take: 'Übernehmen', unlock: 'Freischalten', limit: 'Limitierung vorschlagen',
    reject: 'Ablehnen', accept: 'Limitierung annehmen', decline: 'Ablehnen mit Gegenvorschlag', offer: 'Angebot machen',
    info: 'Weitere Infos anfordern', answer: 'Antworten', counter: 'Gegenvorschlag', agree: 'Angebot annehmen',
    steps: 'Zeitplan bearbeiten', start: 'Arbeit beginnen', prerelease: 'Testversion bereitstellen', complete: kind === 'custom' ? 'Freischalten' : 'Abschließen',
    dispute: 'Streit melden', undispute: 'Streit zurückziehen',
  }
  return map[a]
}

/** Verlaufseinträge: Art → Text */
export const REQUEST_ENTRY_LABELS: Readonly<Record<string, string>> = {
  request: 'Anfrage', comment: 'Kommentar', take: 'Übernommen', cancel: 'Storniert', unlock: 'Freigeschaltet', limit: 'Limitierung',
  reject: 'Abgelehnt', accept: 'Angenommen', decline: 'Abgelehnt', offer: 'Angebot', info: 'Rückfrage', answer: 'Antwort',
  counter: 'Gegenvorschlag', agree: 'Zugestimmt', steps: 'Zeitplan', status: 'Stand', prerelease: 'Testversion', complete: 'Abgeschlossen',
  dispute: 'Streit gemeldet', undispute: 'Streit zurückgezogen', resolve: 'Streit geklärt', dismiss: 'Streit abgewiesen', payout: 'Auszahlung',
  modify: 'Item geändert', disable: 'Item deaktiviert', enable: 'Item wieder aktiv', remove: 'Item gelöscht',
}

/**
 * Erlaubte Schritte je Rolle und Stand (Server prüft jede Aktion damit, die Oberfläche zeigt danach Knöpfe).
 * `assigned` = es gibt schon eine zuständige Person (Dienstleistung); ohne kann jeder Anbieter übernehmen.
 */
export function requestActions(r: RequestState, role: RequestRole, assigned = true): RequestAction[] {
  if (CLOSED_REQUEST_STATUSES.includes(r.status)) return []
  if (r.kind === 'service' && r.market) return marketActions(r, role)
  if (r.kind === 'custom') {
    if (role === 'provider') return r.turn === 'provider' ? ['unlock', 'limit', 'reject', 'comment'] : ['reject', 'comment']
    return r.turn === 'buyer' ? ['accept', 'decline', 'comment', 'cancel'] : ['comment', 'cancel']
  }
  if (role === 'provider') {
    const base: RequestAction[] = assigned ? [] : ['take']
    if (r.status === 'open') return [...base, ...(r.turn === 'provider' ? ['offer', 'info'] as const : []), 'comment', 'cancel']
    if (r.status === 'planning') return [...base, 'steps', 'start', 'comment', 'cancel']
    return [...base, 'steps', 'prerelease', 'complete', 'comment', 'cancel']
  }
  if (r.status === 'open' && r.turn === 'buyer') return r.infoRequested ? ['answer', 'comment', 'cancel'] : (r.hasOffer ? ['agree', 'counter', 'comment', 'cancel'] : ['comment', 'cancel'])
  return ['comment', 'cancel']
}

/**
 * Marktplatz: wie eine Dienstleistung, aber immer zugeteilt (der Anbieter ist das Mitglied). Nach der Zahlung kann jede
 * Seite Streit melden; solange er offen ist, geht nur noch Kommentieren, wer gemeldet hat, kann ihn zurückziehen, und der
 * Anbieter kann weiter stornieren (der Käufer bekommt dann alles zurück).
 */
function marketActions(r: RequestState, role: RequestRole): RequestAction[] {
  const base = requestActions({ ...r, market: false }, role, true)
  if (r.dispute) return [...(r.dispute === role ? ['undispute' as const] : []), ...(role === 'provider' ? ['cancel' as const] : []), 'comment']
  return r.status === 'open' ? base : [...base.filter(a => a !== 'cancel'), 'dispute', 'cancel']
}

/** Preis mit Priorität: hoch = Aufschlag, niedrig = Abschlag (in % oder fest), nie unter 0 */
export interface PriorityRule { mode: 'pct' | 'fixed', value: number }
export function priorityPrice(base: number, priority: RequestPriority, high: PriorityRule, low: PriorityRule): number {
  if (priority === 'normal') return base
  const rule = priority === 'high' ? high : low
  const delta = rule.mode === 'pct' ? Math.round((base * rule.value) / 100) : rule.value
  return Math.max(0, priority === 'high' ? base + delta : base - delta)
}

export const priorityLabel = (p: string) => (p === 'high' ? 'Hoch' : p === 'low' ? 'Niedrig' : 'Normal')

/** Rangfolge für die Liste des Anbieters: hoch, normal, niedrig */
export const priorityRank = (p: string) => (p === 'high' ? 0 : p === 'normal' ? 1 : 2)

export function priorityText(rule: PriorityRule, priority: 'high' | 'low', currency = 'Credits'): string {
  const sign = priority === 'high' ? '+' : '−'
  return rule.mode === 'pct' ? `${sign}${rule.value} %` : `${sign}${rule.value.toLocaleString('de-DE')} ${currency}`
}

/**
 * Erstattung bei Storno einer Dienstleistung: durch den Anbieter alles (Anfragegebühr und gezahlter Preis), durch den
 * Käufer in Planung `refundPct` Prozent des gezahlten Preises, sonst nichts (die Anfragegebühr nie).
 */
export function serviceCancelRefund(r: { status: RequestStatus, fee: number, paid: number, refundPct: number }, by: RequestRole): number {
  if (by === 'provider') return r.fee + r.paid
  if (r.status === 'planning') return Math.round((r.paid * r.refundPct) / 100)
  return 0
}

/** Bekommt der Anbieter bei einem Käufer-Storno etwas? (Marktplatz, Paket 6: der nicht erstattete Teil) */
export const serviceKeepOnCancel = (r: { status: RequestStatus, paid: number, refundPct: number }) => r.paid - serviceCancelRefund({ ...r, fee: 0 }, 'buyer')

/* ------------------------------------------------------------------ Bedingungen am Produkt */

/** Je Produkt einstellbare Werte für Anfragen (individuelle Items und Dienstleistungen) */
export interface RequestTerms {
  /** Individuell: Ablehnungsgebühr (der Prüfer entscheidet per Haken, ob sie fällig wird) */
  rejectionFee: number
  /** Dienstleistung: Anfragegebühr, sofort abgebucht, nicht erstattet */
  requestFee: number
  /** Dienstleistung: Erstattung bei Storno in Planung (Prozent des vereinbarten Preises) */
  planningRefundPct: number
  /** Verhandlungsrunden; null = Shop-Einstellung */
  maxRounds: number | null
  /** Frist für eine Antwort in Tagen; null = Shop-Einstellung */
  deadlineDays: number | null
  /** Dienstleistung: zuständige Person; null = jeder mit „Dienstleistungen verwalten“ */
  providerId: number | null
  /** Dienstleistung: Priorität hoch (Wert 0 = nicht wählbar) */
  prioHigh: PriorityRule
  /** Dienstleistung: Priorität niedrig (Wert 0 = nicht wählbar) */
  prioLow: PriorityRule
  /** Dienstleistung: beim Abschluss ein Item in die Spieler-Items des Käufers legen können */
  linkItem: boolean
}

export const DEFAULT_REQUEST_TERMS: RequestTerms = {
  rejectionFee: 0, requestFee: 0, planningRefundPct: 50, maxRounds: null, deadlineDays: null, providerId: null,
  prioHigh: { mode: 'pct', value: 0 }, prioLow: { mode: 'pct', value: 0 }, linkItem: true,
}

const int = (v: unknown, d: number, min: number, max: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : d
  return Math.min(max, Math.max(min, n))
}
const optInt = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : null)
const rule = (v: unknown, max: number): PriorityRule => {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const mode = r.mode === 'fixed' ? 'fixed' : 'pct'
  return { mode, value: int(r.value, 0, 0, mode === 'pct' ? Math.min(max, 1000) : max) }
}

export function normalizeRequestTerms(raw: unknown): RequestTerms {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const low = rule(r.prioLow, 1_000_000)
  return {
    rejectionFee: int(r.rejectionFee, 0, 0, 1_000_000),
    requestFee: int(r.requestFee, 0, 0, 1_000_000),
    planningRefundPct: int(r.planningRefundPct, DEFAULT_REQUEST_TERMS.planningRefundPct, 0, 100),
    maxRounds: optInt(r.maxRounds, 1, 20),
    deadlineDays: optInt(r.deadlineDays, 1, 90),
    providerId: typeof r.providerId === 'number' && r.providerId > 0 ? r.providerId : null,
    prioHigh: rule(r.prioHigh, 1_000_000),
    // Abschlag in Prozent höchstens 100
    prioLow: low.mode === 'pct' ? { ...low, value: Math.min(100, low.value) } : low,
    linkItem: typeof r.linkItem === 'boolean' ? r.linkItem : true,
  }
}

/** Welche Prioritäten der Käufer wählen kann */
export function priorityOptions(t: Pick<RequestTerms, 'prioHigh' | 'prioLow'>): RequestPriority[] {
  return ['normal', ...(t.prioHigh.value > 0 ? ['high' as const] : []), ...(t.prioLow.value > 0 ? ['low' as const] : [])]
}

/* ------------------------------------------------------------------ Eingaben prüfen */

export const REQUEST_LIMITS = { title: 128, description: 4000, comment: 2000, estimate: 128, url: 512, steps: 30 } as const

/** Neue Anfrage: null = in Ordnung */
export function newRequestError(kind: RequestKind, input: { title: string, description: string, className?: string }): string | null {
  if (!input.title.trim()) return kind === 'custom' ? 'Bitte einen Namen für das Item angeben.' : 'Bitte einen kurzen Titel angeben.'
  if (input.title.length > REQUEST_LIMITS.title) return `Der Titel ist zu lang (höchstens ${REQUEST_LIMITS.title} Zeichen).`
  if (input.description.length > REQUEST_LIMITS.description) return 'Die Beschreibung ist zu lang.'
  if (kind === 'service' && input.description.trim().length < 20) return 'Bitte ausführlich beschreiben, was du möchtest (mindestens 20 Zeichen).'
  if (kind === 'custom') {
    const c = (input.className ?? '').trim()
    if (!c) return 'Bitte den Klassennamen angeben.'
    if (!/^[\w.-]{1,255}$/.test(c)) return `„${c}“ ist kein gültiger Klassenname (Buchstaben, Ziffern, _ . -).`
  }
  return null
}

/** Limitierung eines individuellen Items prüfen */
export function limitError(scope: WeaponScope, classes: readonly string[], pools: readonly string[] = WEAPON_POOLS): string | null {
  if (scope === 'alle') return 'Bitte „nur“ oder „alle außer“ wählen; ohne Limitierung einfach freischalten.'
  if (!classes.length) return 'Bitte mindestens eine Waffenklasse wählen.'
  const bad = classes.find(c => !pools.includes(c))
  if (bad) return `Unbekannte Waffenklasse „${bad}“.`
  return null
}

/**
 * Paket 6: freigeschaltetes individuelles Item nachträglich ändern (nur Prüfer). Anders als beim Vorschlag ist „alle“
 * erlaubt (Limitierung aufheben). null = in Ordnung.
 */
export function itemChangeError(input: { className: string, scope: WeaponScope, scopeClasses: readonly string[] }, pools: readonly string[] = WEAPON_POOLS): string | null {
  const c = input.className.trim()
  if (!/^[\w.-]{1,255}$/.test(c)) return `„${c}“ ist kein gültiger Klassenname (Buchstaben, Ziffern, _ . -).`
  if (input.scope === 'alle') return null
  return limitError(input.scope, input.scopeClasses, pools)
}

/** Zeitplan-Schritt einer Dienstleistung */
export interface RequestStep { id?: number, title: string, dueOn: string | null, status: 'open' | 'doing' | 'done' }
export const STEP_STATUSES = [
  { key: 'open', label: 'Offen' },
  { key: 'doing', label: 'Läuft' },
  { key: 'done', label: 'Erledigt' },
] as const

export function stepsError(steps: readonly RequestStep[]): string | null {
  if (steps.length > REQUEST_LIMITS.steps) return `Höchstens ${REQUEST_LIMITS.steps} Schritte.`
  for (const s of steps) {
    if (!s.title.trim()) return 'Jeder Schritt braucht einen Titel.'
    if (s.title.length > REQUEST_LIMITS.title) return 'Ein Schritt-Titel ist zu lang.'
    if (s.dueOn != null && !/^\d{4}-\d{2}-\d{2}$/.test(s.dueOn)) return 'Ungültiges Datum in einem Schritt.'
  }
  return null
}

/** Ist eine Runde zu viel? `round` = bisherige Angebote (Dienstleistung) bzw. Limitierungen (individuell) */
export const roundsExhausted = (round: number, maxRounds: number) => round >= maxRounds

/** Frist ab jetzt */
export const requestDue = (now: Date, days: number) => new Date(now.getTime() + days * 86_400_000)
