import { CREDIT_EVENT_TYPES, CREDIT_LIMITS, type StreakMark } from './credits.ts'
import { eventTypeLabel, type EventType } from './missions/event.ts'

/*
 * Punkteshop, Paket 2 (Teil 2): Meilenstein-Regeln. Eine Regel verknüpft Bedingungen mit UND und zahlt einen Betrag,
 * einmalig oder wiederkehrend („alle 100 Stunden Kern-Infanterie: 50 Credits“). Die Stufe einer Person ist das Minimum
 * über alle Bedingungen von floor(Ist / Schwelle); Ja/Nein-Bedingungen (Ausbildungs-Meilenstein) begrenzen nur. Einmalige
 * Regeln enden bei Stufe 1. Was beim ersten Prüfen schon erreicht ist, zählt als erreicht und zahlt nichts (Server).
 */

export const CREDIT_RULE_KINDS = [
  { key: 'hours_total', label: 'Einsatzstunden gesamt', unit: 'h', needs: null },
  { key: 'hours_area', label: 'Einsatzstunden im Bereich', unit: 'h', needs: 'area' },
  { key: 'hours_type', label: 'Einsatzstunden je Eventtyp', unit: 'h', needs: 'type' },
  { key: 'hours_training', label: 'Ausbildungsstunden gesamt', unit: 'h', needs: null },
  { key: 'ops_total', label: 'Teilnahmen gesamt', unit: 'Einsätze', needs: null },
  { key: 'ops_type', label: 'Teilnahmen je Eventtyp', unit: 'Einsätze', needs: 'type' },
  { key: 'streak', label: 'Serie je Eventtyp (längste)', unit: 'in Folge', needs: 'type' },
  { key: 'member_days', label: 'Mitgliedsdauer', unit: 'Tage', needs: null },
  { key: 'milestone', label: 'Ausbildungs-Meilenstein erreicht', unit: '', needs: 'milestone' },
] as const
export type CreditRuleKind = (typeof CREDIT_RULE_KINDS)[number]['key']
const KIND_KEYS = new Set<string>(CREDIT_RULE_KINDS.map(k => k.key))
export const creditRuleKind = (key: string) => CREDIT_RULE_KINDS.find(k => k.key === key)

export interface CreditRuleCondition {
  kind: CreditRuleKind
  /** Schwelle (Stunden, Anzahl, Tage); bei „milestone“ ohne Bedeutung (1) */
  value: number
  areaId?: number
  type?: EventType
  milestoneId?: number
}

export interface CreditRuleDraft {
  name: string
  conditions: CreditRuleCondition[]
  amount: number
  repeat: boolean
  active: boolean
}

/** Stand einer Person für die Regeln (Lebenszeit, nicht erst seit dem Start der Credits) */
export interface CreditRuleStats {
  /** Einsatzzeit gesamt, jede Stunde einmal (Stundennachweis) */
  hours: number
  /** Ausbildungszeit gesamt */
  training: number
  /** Einsatzzeit je Bereich inkl. Altstunden und Weitergabe */
  areaHours: ReadonlyMap<number, number>
  /** Gutgeschriebene Stunden je Eventtyp (ohne zurückgehaltene) */
  typeHours: ReadonlyMap<string, number>
  /** Gutgeschriebene Teilnahmen gesamt */
  ops: number
  typeOps: ReadonlyMap<string, number>
  /** Längste Serie je Eventtyp */
  typeStreak: ReadonlyMap<string, number>
  /** Tage seit Eintritt */
  memberDays: number
  milestones: ReadonlySet<number>
}

export const EMPTY_RULE_STATS: CreditRuleStats = {
  hours: 0, training: 0, areaHours: new Map(), typeHours: new Map(), ops: 0, typeOps: new Map(), typeStreak: new Map(), memberDays: 0, milestones: new Set(),
}

export const CREDIT_RULE_LIMITS = { conditions: 8, value: 100_000, rules: 200, level: 10_000 } as const

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number.NaN)
const posInt = (v: unknown) => {
  const n = num(v)
  return Number.isInteger(n) && n > 0 ? n : undefined
}

/** Bedingungen aus der Datenbank oder dem Formular; Unbekanntes fällt weg */
export function normalizeRuleConditions(raw: unknown): CreditRuleCondition[] {
  if (!Array.isArray(raw)) return []
  const out: CreditRuleCondition[] = []
  for (const x of raw.slice(0, CREDIT_RULE_LIMITS.conditions)) {
    if (!x || typeof x !== 'object') continue
    const r = x as Record<string, unknown>
    if (typeof r.kind !== 'string' || !KIND_KEYS.has(r.kind)) continue
    const kind = r.kind as CreditRuleKind
    const c: CreditRuleCondition = { kind, value: kind === 'milestone' ? 1 : Math.round(num(r.value) * 100) / 100 }
    const needs = creditRuleKind(kind)!.needs
    if (needs === 'area') c.areaId = posInt(r.areaId)
    if (needs === 'milestone') c.milestoneId = posInt(r.milestoneId)
    if (needs === 'type' && typeof r.type === 'string' && (CREDIT_EVENT_TYPES as readonly string[]).includes(r.type)) c.type = r.type as EventType
    out.push(c)
  }
  return out
}

/** Prüfung einer Regel vor dem Speichern; null = in Ordnung */
export function creditRuleError(d: CreditRuleDraft): string | null {
  if (!d.name.trim()) return 'Bitte einen Namen angeben.'
  if (d.name.length > 128) return 'Der Name ist zu lang (höchstens 128 Zeichen).'
  if (!Number.isInteger(d.amount) || d.amount < 1 || d.amount > CREDIT_LIMITS.amount) return `Der Betrag muss eine ganze Zahl von 1 bis ${CREDIT_LIMITS.amount.toLocaleString('de-DE')} sein.`
  if (!d.conditions.length) return 'Mindestens eine Bedingung angeben.'
  if (d.conditions.length > CREDIT_RULE_LIMITS.conditions) return `Höchstens ${CREDIT_RULE_LIMITS.conditions} Bedingungen.`
  for (const c of d.conditions) {
    const k = creditRuleKind(c.kind)
    if (!k) return 'Unbekannte Bedingung.'
    if (k.needs === 'area' && !c.areaId) return `„${k.label}“: Bitte einen Bereich wählen.`
    if (k.needs === 'type' && !c.type) return `„${k.label}“: Bitte einen Eventtyp wählen.`
    if (k.needs === 'milestone' && !c.milestoneId) return `„${k.label}“: Bitte einen Meilenstein wählen.`
    if (c.kind !== 'milestone' && (!Number.isFinite(c.value) || c.value <= 0 || c.value > CREDIT_RULE_LIMITS.value)) {
      return `„${k.label}“: Die Schwelle muss größer als 0 und höchstens ${CREDIT_RULE_LIMITS.value.toLocaleString('de-DE')} sein.`
    }
    if ((c.kind === 'ops_total' || c.kind === 'ops_type' || c.kind === 'streak' || c.kind === 'member_days') && !Number.isInteger(c.value)) {
      return `„${k.label}“: Bitte eine ganze Zahl angeben.`
    }
  }
  if (d.repeat && d.conditions.every(c => c.kind === 'milestone')) return 'Nur Meilenstein-Bedingungen lassen sich nicht wiederholen.'
  return null
}

/** Ist-Wert einer Bedingung; bei „milestone“ 1 (erreicht) oder 0 */
export function conditionActual(c: CreditRuleCondition, st: CreditRuleStats): number {
  switch (c.kind) {
    case 'hours_total': return st.hours
    case 'hours_area': return c.areaId ? st.areaHours.get(c.areaId) ?? 0 : 0
    case 'hours_type': return c.type ? st.typeHours.get(c.type) ?? 0 : 0
    case 'hours_training': return st.training
    case 'ops_total': return st.ops
    case 'ops_type': return c.type ? st.typeOps.get(c.type) ?? 0 : 0
    case 'streak': return c.type ? st.typeStreak.get(c.type) ?? 0 : 0
    case 'member_days': return st.memberDays
    case 'milestone': return c.milestoneId && st.milestones.has(c.milestoneId) ? 1 : 0
  }
}

/** Wie oft die Schwelle erreicht ist (Rundungsrest von Stunden zählt mit, 99,999 h = 100 h) */
const timesOf = (actual: number, value: number) => Math.floor(actual / value + 1e-9)

/**
 * Stufe einer Person: Minimum über alle Bedingungen. Ja/Nein-Bedingungen begrenzen nur (erfüllt = keine Grenze,
 * sonst 0). Einmalige Regeln höchstens 1; nur Ja/Nein-Bedingungen = 1, wenn alle erfüllt.
 */
export function ruleLevel(rule: { conditions: readonly CreditRuleCondition[], repeat: boolean }, st: CreditRuleStats): number {
  if (!rule.conditions.length) return 0
  let level = Number.POSITIVE_INFINITY
  for (const c of rule.conditions) {
    const a = conditionActual(c, st)
    if (c.kind === 'milestone') {
      if (a < 1) return 0
      continue
    }
    level = Math.min(level, timesOf(a, c.value))
  }
  if (level === Number.POSITIVE_INFINITY) return 1
  return Math.max(0, Math.min(rule.repeat ? level : 1, CREDIT_RULE_LIMITS.level))
}

/**
 * Fortschritt zur nächsten Stufe (0–1) und die fehlenden Werte je Bedingung, für die Anzeige im Konto. Bei einmaligen
 * Regeln nach dem Erreichen 1.
 */
export function ruleProgress(rule: { conditions: readonly CreditRuleCondition[], repeat: boolean }, st: CreditRuleStats, reached: number) {
  const next = rule.repeat ? reached + 1 : 1
  if (!rule.repeat && reached >= 1) return { next, pct: 1, parts: [] as { condition: CreditRuleCondition, actual: number, target: number }[] }
  const parts = rule.conditions.map((c) => {
    const target = c.kind === 'milestone' ? 1 : c.value * next
    return { condition: c, actual: conditionActual(c, st), target }
  })
  const pct = parts.length ? Math.min(...parts.map(p => Math.min(1, p.actual / p.target))) : 0
  return { next, pct, parts }
}

/** Längste Serie: anwesend zählt, entschuldigt pausiert, unentschuldigt unterbricht */
export function longestCreditStreak(seq: readonly StreakMark[]): number {
  let best = 0
  let cur = 0
  for (const m of seq) {
    if (m === 'unexcused') cur = 0
    else if (m === 'present') best = Math.max(best, ++cur)
  }
  return best
}

export interface CreditRuleLabels {
  area: (id: number) => string
  milestone: (id: number) => string
}

const fmt = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 2 })

/** Eine Bedingung als Text, z. B. „100 h im Bereich Kern-Infanterie“ */
export function conditionText(c: CreditRuleCondition, labels: CreditRuleLabels, factor = 1): string {
  const v = fmt(c.value * factor)
  const t = c.type ? eventTypeLabel(c.type) : '?'
  switch (c.kind) {
    case 'hours_total': return `${v} h Einsatzzeit`
    case 'hours_area': return `${v} h im Bereich ${c.areaId ? labels.area(c.areaId) : '?'}`
    case 'hours_type': return `${v} h ${t}`
    case 'hours_training': return `${v} h Ausbildungszeit`
    case 'ops_total': return `${v} Teilnahmen`
    case 'ops_type': return `${v} × ${t}`
    case 'streak': return `${v} × ${t} in Folge`
    case 'member_days': return `${v} Tage Mitglied`
    case 'milestone': return `Meilenstein „${c.milestoneId ? labels.milestone(c.milestoneId) : '?'}“`
  }
}

/** Die ganze Regel als Satz: „Alle 100 h im Bereich X und 10 × Hauptevent: 50 Credits“ */
export function creditRuleText(rule: { conditions: readonly CreditRuleCondition[], repeat: boolean, amount: number }, labels: CreditRuleLabels, currency = 'Credits'): string {
  const list = rule.conditions.map(c => conditionText(c, labels)).join(' und ')
  return `${rule.repeat ? 'Alle' : 'Einmal bei'} ${list}: ${fmt(rule.amount)} ${currency}`
}

/** Wurden die Bedingungen oder „wiederkehrend“ geändert? Dann beginnt die Regel neu (Server setzt die Stufen zurück). */
export function ruleLogicChanged(a: { conditions: readonly CreditRuleCondition[], repeat: boolean }, b: { conditions: readonly CreditRuleCondition[], repeat: boolean }): boolean {
  return a.repeat !== b.repeat || JSON.stringify(normalizeRuleConditions(a.conditions)) !== JSON.stringify(normalizeRuleConditions(b.conditions))
}

/* ------------------------------------------------------------------ Grundstatistik */

/** Median einer Zahlenliste (leer = 0) */
export function median(values: readonly number[]): number {
  if (!values.length) return 0
  const v = [...values].sort((a, b) => a - b)
  const mid = Math.floor(v.length / 2)
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2
}

/** Monate „YYYY-MM“ von `from` bis `to` (beide eingeschlossen), aufsteigend */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = []
  let [y, m] = from.split('-').map(Number) as [number, number]
  const [ty, tm] = to.split('-').map(Number) as [number, number]
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m++
    if (m > 12) {
      m = 1
      y++
    }
    if (out.length > 240) break
  }
  return out
}
