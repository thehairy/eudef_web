/**
 * Entwicklerportal › 10 Rechenregeln: Rechenregeln (Stunden, Beförderung) gibt es in Versionen. Welche Versionen es
 * gibt, legt der Code fest (CALC_RULES); welche gerade zählt, steht in der Datenbank (setting `calcRules`) und wirkt
 * sofort für alle, ohne Deploy.
 *
 * Ablauf einer Änderung (wie ein „Container“, der eingespielt, live gesetzt, zurückgenommen und aufgelöst wird):
 * 1. Schatten: Eine neue Version kommt per Deploy dazu. Es zählt weiter die bisherige (`stable`), die neue rechnet nur
 *    auf der Vergleichsseite mit (alt und neu je Person, Folgen beim Umschalten).
 * 2. Umschalten: Ab dann zählt die neue Version, die alte rechnet als Rückfall mit; zurück geht jederzeit. Weil Stunden
 *    und Beförderungsstand immer aus den Rohdaten berechnet werden, ändert das keine gespeicherten Daten. Was in der
 *    Zwischenzeit einmalig passiert ist (Freigaben aus Stunden-Bedingungen, LMS-Meldungen, ausgesprochene
 *    Beförderungen), bleibt bestehen.
 * 3. Auflösen: Zählt die neue Version seit CALC_RULE_CLEANUP_DAYS Tagen, schlägt die Seite vor, die alte im Code zu
 *    entfernen und `stable` auf die neue zu setzen (Anleitung: docs/rechenregeln.md).
 *
 * Reine Regeln ohne Datenbank: Verzeichnis, Zustand je Regel, Auswahl der Funktionen, Vergleich.
 */
import type { AreaAccount } from '../missions/hours.ts'
import type { PromotionInfo } from '../promotion.ts'
import { HOURS_V1, type HoursRule, type HoursTotals } from './hours.ts'
import { PROMOTION_V1, type PromotionRule } from './promotion.ts'

export * from './hours.ts'
export * from './promotion.ts'

export const CALC_RULES_SETTING = 'calcRules'

/** Ab so vielen Tagen mit der neuesten Version schlägt die Seite vor, die alte im Code auszubauen */
export const CALC_RULE_CLEANUP_DAYS = 14

export interface CalcRuleVersion<R> {
  /** Kurz und eindeutig je Regel, z. B. „1“, „2“ */
  version: string
  title: string
  /** Was diese Version rechnet bzw. anders rechnet als die vorige */
  description: string
  /** PR, mit dem die Version kam (Nummer im Portal-Repo) */
  pr?: number
  rule: R
}

export interface CalcRuleDef<R> {
  title: string
  description: string
  /** Version, die ohne Eintrag in der Datenbank zählt; beim Auflösen auf die neue Version setzen */
  stable: string
  /** Älteste zuerst; die letzte ist die neueste */
  versions: readonly CalcRuleVersion<R>[]
}

/**
 * Verzeichnis der Rechenregeln. Neue Version: Datei neben der alten anlegen (z. B. hours-v2.ts mit
 * `{ ...HOURS_V1, account: … }`), hier hinten anhängen, `stable` NICHT ändern. Details in docs/rechenregeln.md.
 */
export const CALC_RULES = {
  hours: {
    title: 'Stundenberechnung',
    description: 'Gutschrift je Teilnahme (AAR, Zeitstaffel), Stundenkonto je Bereich mit Weitergaben, Summen im Stundennachweis. Wirkt auf Profil, Beförderung, Ausbildungscenter, Wechselregeln und LMS-Meldungen.',
    stable: '1',
    versions: [
      {
        version: '1',
        title: 'Rechnung seit Phase 6',
        description: 'Gespeicherte AAR-Gutschrift, Zeitstaffel nach Feedback, Weitergabe je Faktor (nicht verkettet) für Altstunden, Teilnahmen und besondere Einsatzzeit; Ausbildungszeit ohne Weitergabe.',
        rule: HOURS_V1,
      },
    ],
  } satisfies CalcRuleDef<HoursRule>,
  promotion: {
    title: 'Beförderungsvoraussetzungen',
    description: '+KI seit der letzten Beförderung, Voraussetzungen und Status der nächsten Beförderung, Ø Missionsdauer mit Mindest- und Regulärzeit, Wechselregeln der Laufbahnen.',
    stable: '1',
    versions: [
      {
        version: '1',
        title: 'Rechnung seit Phase 7',
        description: '+KI = KI-Anteil aller Teilnahmen nach dem Stichtag; Status fällig, Ernennung, prüfen, bald, in Arbeit; Tage aus Ø Missionsdauer (Hauptevents und gewertete Offduties).',
        rule: PROMOTION_V1,
      },
    ],
  } satisfies CalcRuleDef<PromotionRule>,
}

export type CalcRuleKey = keyof typeof CALC_RULES
export const CALC_RULE_KEYS = Object.keys(CALC_RULES) as CalcRuleKey[]
export const isCalcRuleKey = (v: unknown): v is CalcRuleKey => typeof v === 'string' && Object.hasOwn(CALC_RULES, v)

/** Verzeichnis in der Form, die die Funktionen unten erwarten (Tests übergeben eigene Verzeichnisse) */
export interface CalcRuleRegistry {
  hours: CalcRuleDef<HoursRule>
  promotion: CalcRuleDef<PromotionRule>
}

/** Die Funktionen, mit denen gerade gerechnet wird, und ihre Versionen */
export interface CalcRules {
  versions: Record<CalcRuleKey, string>
  hours: HoursRule
  promotion: PromotionRule
}

/** Gespeicherter Stand je Regel: Version, seit wann (ISO) und von wem */
export interface CalcRuleStored {
  version: string
  at: string | null
  by: number | null
}

/** Gespeicherte Einstellung säubern: nur bekannte Schlüssel, Version als Text */
export function normalizeCalcRulesStored(raw: unknown): Partial<Record<CalcRuleKey, CalcRuleStored>> {
  const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const out: Partial<Record<CalcRuleKey, CalcRuleStored>> = {}
  for (const key of CALC_RULE_KEYS) {
    const v = r[key] as Partial<CalcRuleStored> | undefined
    if (!v || typeof v !== 'object' || typeof v.version !== 'string' || !v.version.trim()) continue
    out[key] = {
      version: v.version.trim().slice(0, 16),
      at: typeof v.at === 'string' && !Number.isNaN(Date.parse(v.at)) ? v.at : null,
      by: typeof v.by === 'number' && Number.isInteger(v.by) ? v.by : null,
    }
  }
  return out
}

/**
 * single = nur eine Version im Code; shadow = es gibt eine neuere Version, die nur mitrechnet;
 * switched = die neueste Version zählt, die vorige rechnet als Rückfall mit.
 */
export type CalcRuleMode = 'single' | 'shadow' | 'switched'

export interface CalcRuleState {
  key: CalcRuleKey
  /** Version, die zählt */
  active: string
  /** Version, die zum Vergleich mitrechnet (null = keine) */
  compare: string | null
  mode: CalcRuleMode
  /** Seit wann die Version zählt (ISO); null = ohne Eintrag (Standard aus dem Code) */
  since: string | null
  by: number | null
  /** Gespeicherte Version, die es im Code nicht mehr gibt (dann zählt `stable`) */
  missing: string | null
  /** Alte Version kann im Code ausgebaut werden */
  cleanup: boolean
}

const DAY = 24 * 3600 * 1000

/** Zustand einer Regel aus Verzeichnis und gespeichertem Stand */
export function calcRuleState<R>(key: CalcRuleKey, def: CalcRuleDef<R>, stored: CalcRuleStored | undefined, now: Date): CalcRuleState {
  const ids = def.versions.map(v => v.version)
  const known = stored && ids.includes(stored.version)
  const active = known ? stored.version : (ids.includes(def.stable) ? def.stable : ids[ids.length - 1]!)
  const idx = ids.indexOf(active)
  const newest = ids.length - 1
  const mode: CalcRuleMode = ids.length < 2 ? 'single' : idx < newest ? 'shadow' : 'switched'
  const compare = mode === 'single' ? null : mode === 'shadow' ? ids[newest]! : ids[newest - 1]!
  const since = known ? stored.at : null
  const at = since ? Date.parse(since) : Number.NaN
  return {
    key,
    active,
    compare,
    mode,
    since,
    by: known ? stored.by : null,
    missing: stored && !known ? stored.version : null,
    cleanup: mode === 'switched' && Number.isFinite(at) && now.getTime() - at >= CALC_RULE_CLEANUP_DAYS * DAY,
  }
}

/** Zustand aller Regeln */
export function calcRuleStates(stored: Partial<Record<CalcRuleKey, CalcRuleStored>>, now: Date, registry: CalcRuleRegistry = CALC_RULES): Record<CalcRuleKey, CalcRuleState> {
  return {
    hours: calcRuleState('hours', registry.hours, stored.hours, now),
    promotion: calcRuleState('promotion', registry.promotion, stored.promotion, now),
  }
}

function pick<R>(def: CalcRuleDef<R>, version: string | undefined): CalcRuleVersion<R> {
  return def.versions.find(v => v.version === version) ?? def.versions.find(v => v.version === def.stable) ?? def.versions[def.versions.length - 1]!
}

/** Funktionen zu den genannten Versionen; fehlende oder unbekannte Versionen = `stable` */
export function calcRulesFor(versions: Partial<Record<CalcRuleKey, string>>, registry: CalcRuleRegistry = CALC_RULES): CalcRules {
  const h = pick(registry.hours, versions.hours)
  const p = pick(registry.promotion, versions.promotion)
  return { versions: { hours: h.version, promotion: p.version }, hours: h.rule, promotion: p.rule }
}

/** Die Versionen, die laut Zustand zählen */
export function activeVersions(states: Record<CalcRuleKey, CalcRuleState>): Record<CalcRuleKey, string> {
  return { hours: states.hours.active, promotion: states.promotion.active }
}

/** Fehler im Verzeichnis (leer = in Ordnung): mindestens eine Version, Versionen eindeutig, `stable` vorhanden */
export function calcRuleProblems(registry: CalcRuleRegistry = CALC_RULES): string[] {
  const out: string[] = []
  for (const [key, def] of Object.entries(registry) as [string, CalcRuleDef<unknown>][]) {
    if (!def.versions.length) out.push(`${key}: keine Version`)
    const seen = new Set<string>()
    for (const v of def.versions) {
      if (!/^[\w.-]{1,16}$/.test(v.version)) out.push(`${key}: Version „${v.version}“ ungültig (1–16 Zeichen, Buchstaben, Ziffern, . _ -)`)
      if (seen.has(v.version)) out.push(`${key}: Version ${v.version} doppelt`)
      seen.add(v.version)
      if (!v.title.trim() || !v.description.trim()) out.push(`${key} ${v.version}: Titel oder Beschreibung fehlt`)
    }
    if (!seen.has(def.stable)) out.push(`${key}: stable ${def.stable} gibt es nicht`)
  }
  return out
}

/* ------------------------------------------------------------------ Vergleich alt/neu */

const EPS = 0.005
const differs = (a: number, b: number) => Math.abs(a - b) >= EPS

export type HoursField = 'operation' | 'training' | 'held'

/** Abweichung eines Bereichs: `a` = zählt, `b` = Vergleichsversion */
export interface AccountDiff {
  areaId: number
  field: HoursField
  a: number
  b: number
}

/** Abweichungen zweier Stundenkonten je Bereich und Art (Einsatz-, Ausbildungs-, zurückgehaltene Zeit) */
export function accountDiffs(a: ReadonlyMap<number, AreaAccount> | undefined, b: ReadonlyMap<number, AreaAccount> | undefined): AccountDiff[] {
  const ids = [...new Set([...(a?.keys() ?? []), ...(b?.keys() ?? [])])]
  const out: AccountDiff[] = []
  for (const id of ids) {
    for (const field of ['operation', 'training', 'held'] as const) {
      const x = a?.get(id)?.[field] ?? 0
      const y = b?.get(id)?.[field] ?? 0
      if (differs(x, y)) out.push({ areaId: id, field, a: x, b: y })
    }
  }
  return out
}

/** Abweichung der Summen im Stundennachweis */
export function totalsDiffs(a: HoursTotals | undefined, b: HoursTotals | undefined): { field: HoursField, a: number, b: number }[] {
  return (['operation', 'training', 'held'] as const)
    .map(field => ({ field, a: a?.[field] ?? 0, b: b?.[field] ?? 0 }))
    .filter(d => differs(d.a, d.b))
}

export interface PromotionDiff {
  /** Status (fällig, in Arbeit …) unterscheidet sich */
  status: boolean
  /** Frühestes oder reguläres Datum unterscheidet sich */
  dates: boolean
  /** Voraussetzungen mit anderem Wert: Kürzel und Kurztext je Version */
  reqs: { tag: string, a: string, b: string, metA: boolean, metB: boolean }[]
}

/** Unterschiede zweier Beförderungsstände derselben Person; null = gleich */
export function promotionDiff(a: PromotionInfo | null, b: PromotionInfo | null): PromotionDiff | null {
  if (!a || !b) return a === b ? null : { status: true, dates: true, reqs: [] }
  const reqs: PromotionDiff['reqs'] = []
  const key = (r: PromotionInfo['reqs'][number]) => r.tag ?? r.label
  const tags = [...new Set([...a.reqs.map(key), ...b.reqs.map(key)])]
  for (const t of tags) {
    const x = a.reqs.find(r => key(r) === t)
    const y = b.reqs.find(r => key(r) === t)
    if (x?.short === y?.short && x?.met === y?.met) continue
    reqs.push({ tag: t, a: x?.short ?? '—', b: y?.short ?? '—', metA: !!x?.met, metB: !!y?.met })
  }
  const status = a.status !== b.status
  const dates = a.earliest !== b.earliest || a.regular !== b.regular
  return status || dates || reqs.length ? { status, dates, reqs } : null
}

/** Unterschiede zweier Listen (z. B. Laufbahnen, für die jemand wechselbereit ist): nur in a, nur in b */
export function listDiff<T>(a: readonly T[], b: readonly T[]): { onlyA: T[], onlyB: T[] } {
  return { onlyA: a.filter(x => !b.includes(x)), onlyB: b.filter(x => !a.includes(x)) }
}
