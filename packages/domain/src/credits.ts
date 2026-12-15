import type { EventType } from './missions/event.ts'

/*
 * Punkteshop, Paket 2: Credits. Reine Regeln ohne Datenbank: Einstellungen mit Standardwerten und Prüfung, Abrechnung
 * eines Einsatzes (Teilnahme, globale Events, Rollen-Zusatz), Serien, Beförderungsbetrag und Anzeige.
 * Credits sind ganze Zahlen; gerundet wird je Einsatz und Quelle kaufmännisch. Zeiten und Tage in Europe/Berlin.
 */

export const CREDITS_SETTING = 'credits'

export const CREDIT_EVENT_TYPES = ['main_event', 'off_duty', 'drill', 'training'] as const satisfies readonly EventType[]

/** Quellen mit eigenem Schalter (Adminpanel › Shop › Credits) */
export const CREDIT_SWITCHES = ['participation', 'event', 'role', 'streak', 'milestone', 'promotion', 'rankBonus', 'aar', 'feedback', 'review', 'slot'] as const
export type CreditSwitch = (typeof CREDIT_SWITCHES)[number]

/** Alle Herkünfte einer Buchung, mit Text für Kontoauszug und Statistik */
export const CREDIT_SOURCES = [
  { key: 'participation', label: 'Teilnahme' },
  { key: 'event', label: 'Globales Event' },
  { key: 'role', label: 'Rollen-Zusatz' },
  { key: 'streak', label: 'Serie' },
  { key: 'milestone', label: 'Meilenstein' },
  { key: 'promotion', label: 'Beförderung' },
  { key: 'rankBonus', label: 'Rang-Zuschlag' },
  { key: 'aar', label: 'AAR geschrieben' },
  { key: 'feedback', label: 'Feedbackbogen' },
  { key: 'review', label: 'Anwärter-Bewertung' },
  { key: 'sanction', label: 'Strafe E10' },
  { key: 'slot', label: 'Slot-Pfand' },
  { key: 'manual', label: 'Manuelle Buchung' },
  { key: 'purchase', label: 'Kauf' },
  { key: 'subscription', label: 'Abo-Verlängerung' },
  { key: 'refund', label: 'Erstattung' },
  { key: 'request', label: 'Anfrage' },
  { key: 'gift', label: 'Geschenk' },
  { key: 'market', label: 'Marktplatz' },
  { key: 'interest', label: 'Zinsen' },
  { key: 'decay', label: 'Verfall' },
  { key: 'deposit', label: 'Festgeld' },
] as const satisfies readonly { key: string, label: string }[]
export type CreditSource = (typeof CREDIT_SOURCES)[number]['key']

export const creditSourceLabel = (key: string): string => CREDIT_SOURCES.find(s => s.key === key)?.label ?? key

/** Quellen, die aus einem Einsatz entstehen und gegen den Soll-Stand nachgebucht werden (Bezug `op:<id>`) */
export const OPERATION_SOURCES = ['participation', 'event', 'role', 'aar', 'feedback', 'review', 'streak', 'rankBonus'] as const satisfies readonly CreditSource[]

/** Worauf der dauerhafte Rang-Zuschlag kommt (WUN-70); amounts = AAR, Feedbackbogen, Anwärter-Bewertung */
export const RANK_BONUS_BASES = ['participation', 'event', 'role', 'streak', 'amounts', 'milestone'] as const
export type RankBonusBase = (typeof RANK_BONUS_BASES)[number]

/** Quellen eines Einsatzes, die je Grundlage in den Zuschlag eingehen */
export const RANK_BONUS_SOURCES: Record<RankBonusBase, readonly CreditSource[]> = {
  participation: ['participation'],
  event: ['event'],
  role: ['role'],
  streak: ['streak'],
  amounts: ['aar', 'feedback', 'review'],
  milestone: ['milestone'],
}

export interface RankBonusStep {
  /** Ab diesem Rang (und allen höheren in der Rangfolge) */
  rankId: number
  /** Zuschlag in Prozent */
  pct: number
}

export interface RankBonus {
  steps: RankBonusStep[]
  /** max = nur die höchste erreichte Stufe gilt, sum = erreichte Stufen addieren sich */
  stack: 'max' | 'sum'
  applies: Record<RankBonusBase, boolean>
}

export interface RoleBonus {
  /** role = Slot-Rolle, builder = Missionsbauer (Feld der Mission), zeus = Zeus des Einsatzes */
  kind: 'role' | 'builder' | 'zeus'
  roleId: number | null
  /** pct = Prozent auf die Teilnahme, fixed = fester Betrag */
  mode: 'pct' | 'fixed'
  value: number
}

export interface StreakRule {
  /** N Einsätze in Folge; 0 = aus */
  n: number
  amount: number
}

export interface GlobalEvent {
  id: string
  title: string
  /** Kalendertage einschließlich, YYYY-MM-DD */
  from: string
  to: string
  /** Faktor auf die Teilnahme in Prozent, z. B. 200 */
  factor: number
  /** Leer = alle Eventtypen */
  types: EventType[]
}

/** Regeln, die je Einsatz festgeschrieben werden (Stand credit_config.rev) */
export interface CreditsConfig {
  sources: Record<CreditSwitch, boolean>
  /** Eventtyp zählt überhaupt (global an oder aus) */
  types: Record<EventType, boolean>
  /** Credits je gewertete Stunde */
  rates: Record<EventType, number>
  roleBonus: RoleBonus[]
  streak: Record<EventType, StreakRule>
  /** Betrag beim Erreichen eines Rangs; ranks[rankId] überschreibt default; bonus = dauerhafter Zuschlag ab Rang (WUN-70) */
  promotion: { default: number, ranks: Record<string, number>, bonus: RankBonus }
  /** AAR schreiben (Autor), Feedbackbogen abgeben, Anwärter bewerten */
  amounts: { aar: number, feedback: number, review: number }
  events: GlobalEvent[]
  /** Slot-Pfand je Eventtyp (FED-12, früher „Slot-Gebühr“), beim Einslotten vorgemerkt; 0 = keins */
  slotFee: Record<EventType, number>
}

export interface CreditsSettings {
  /** Hauptschalter: Credits werden gebucht */
  enabled: boolean
  /** Erstes Einschalten (ISO); nur Einsätze ab hier zählen */
  since: string | null
  /** Name der Währung */
  currency: string
  /** Konto ab diesem Rang; null = Standard „Jäger“ */
  minRankId: number | null
  /** Aktueller Regelstand */
  rev: number
  config: CreditsConfig
}

const perType = <T>(v: T): Record<EventType, T> => ({ main_event: v, off_duty: v, drill: v, training: v })

export const DEFAULT_CREDITS_CONFIG: CreditsConfig = {
  sources: { participation: true, event: true, role: true, streak: true, milestone: true, promotion: true, rankBonus: true, aar: true, feedback: true, review: true, slot: true },
  types: perType(true),
  rates: { main_event: 10, off_duty: 5, drill: 10, training: 10 },
  roleBonus: [{ kind: 'builder', roleId: null, mode: 'fixed', value: 20 }],
  streak: { main_event: { n: 4, amount: 20 }, off_duty: { n: 0, amount: 0 }, drill: { n: 0, amount: 0 }, training: { n: 0, amount: 0 } },
  promotion: { default: 25, ranks: {}, bonus: { steps: [], stack: 'max', applies: { participation: true, event: false, role: false, streak: false, amounts: false, milestone: false } } },
  amounts: { aar: 10, feedback: 5, review: 5 },
  events: [],
  slotFee: perType(0),
}

export const DEFAULT_CREDITS_SETTINGS: CreditsSettings = {
  enabled: false,
  since: null,
  currency: 'Credits',
  minRankId: null,
  rev: 0,
  config: DEFAULT_CREDITS_CONFIG,
}

/** Obergrenzen gegen Tippfehler */
export const CREDIT_LIMITS = { rate: 1000, amount: 100_000, factor: 1000, roleBonus: 50, events: 100, streakN: 100, manual: 1_000_000, rankBonusSteps: 50, rankBonusPct: 1000 } as const

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {})
const int = (v: unknown, d: number, min = 0, max: number = CREDIT_LIMITS.amount) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : Number.NaN
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d
}
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
const isType = (v: unknown): v is EventType => typeof v === 'string' && (CREDIT_EVENT_TYPES as readonly string[]).includes(v)
const DAY = /^\d{4}-\d{2}-\d{2}$/

/** Gespeicherte Regeln lesen; Fehlendes und Ungültiges bekommt den Standardwert */
export function normalizeCreditsConfig(raw: unknown): CreditsConfig {
  const o = obj(raw)
  const d = DEFAULT_CREDITS_CONFIG
  const src = obj(o.sources)
  const typ = obj(o.types)
  const rat = obj(o.rates)
  const str = obj(o.streak)
  const fee = obj(o.slotFee)
  const pro = obj(o.promotion)
  const amt = obj(o.amounts)
  const ranks: Record<string, number> = {}
  for (const [k, v] of Object.entries(obj(pro.ranks))) if (/^\d+$/.test(k)) ranks[k] = int(v, 0)
  const bon = obj(pro.bonus)
  const ap = obj(bon.applies)
  const seenStep = new Set<number>()
  const bonus: RankBonus = {
    steps: (Array.isArray(bon.steps) ? bon.steps : []).slice(0, CREDIT_LIMITS.rankBonusSteps).map(obj).flatMap((x): RankBonusStep[] => {
      const rankId = int(x.rankId, 0, 0, 2 ** 31)
      if (!rankId || seenStep.has(rankId)) return []
      seenStep.add(rankId)
      return [{ rankId, pct: int(x.pct, 0, 0, CREDIT_LIMITS.rankBonusPct) }]
    }),
    stack: bon.stack === 'sum' ? 'sum' : 'max',
    applies: Object.fromEntries(RANK_BONUS_BASES.map(k => [k, bool(ap[k], d.promotion.bonus.applies[k])])) as Record<RankBonusBase, boolean>,
  }
  return {
    sources: Object.fromEntries(CREDIT_SWITCHES.map(k => [k, bool(src[k], d.sources[k])])) as Record<CreditSwitch, boolean>,
    types: Object.fromEntries(CREDIT_EVENT_TYPES.map(t => [t, bool(typ[t], d.types[t])])) as Record<EventType, boolean>,
    rates: Object.fromEntries(CREDIT_EVENT_TYPES.map(t => [t, int(rat[t], d.rates[t], 0, CREDIT_LIMITS.rate)])) as Record<EventType, number>,
    roleBonus: (Array.isArray(o.roleBonus) ? o.roleBonus : d.roleBonus).slice(0, CREDIT_LIMITS.roleBonus).map(obj).flatMap((b): RoleBonus[] => {
      const kind = b.kind === 'role' || b.kind === 'builder' || b.kind === 'zeus' ? b.kind : null
      if (!kind) return []
      const roleId = kind === 'role' ? int(b.roleId, 0, 0, 2 ** 31) : null
      if (kind === 'role' && !roleId) return []
      const mode = b.mode === 'pct' ? 'pct' : 'fixed'
      return [{ kind, roleId, mode, value: int(b.value, 0, 0, mode === 'pct' ? CREDIT_LIMITS.factor : CREDIT_LIMITS.amount) }]
    }),
    streak: Object.fromEntries(CREDIT_EVENT_TYPES.map((t) => {
      const x = obj(str[t])
      return [t, { n: int(x.n, d.streak[t].n, 0, CREDIT_LIMITS.streakN), amount: int(x.amount, d.streak[t].amount) }]
    })) as Record<EventType, StreakRule>,
    promotion: { default: int(pro.default, d.promotion.default), ranks, bonus },
    amounts: { aar: int(amt.aar, d.amounts.aar), feedback: int(amt.feedback, d.amounts.feedback), review: int(amt.review, d.amounts.review) },
    events: (Array.isArray(o.events) ? o.events : []).slice(0, CREDIT_LIMITS.events).map(obj).flatMap((e): GlobalEvent[] => {
      const from = typeof e.from === 'string' && DAY.test(e.from) ? e.from : null
      const to = typeof e.to === 'string' && DAY.test(e.to) ? e.to : null
      if (!from || !to) return []
      return [{
        id: typeof e.id === 'string' && e.id ? e.id.slice(0, 32) : `${from}-${to}`,
        title: typeof e.title === 'string' ? e.title.trim().slice(0, 80) : '',
        from,
        to,
        factor: int(e.factor, 100, 100, CREDIT_LIMITS.factor),
        types: Array.isArray(e.types) ? [...new Set(e.types.filter(isType))] : [],
      }]
    }),
    slotFee: Object.fromEntries(CREDIT_EVENT_TYPES.map(t => [t, int(fee[t], d.slotFee[t])])) as Record<EventType, number>,
  }
}

export function normalizeCreditsSettings(raw: unknown): CreditsSettings {
  const o = obj(raw)
  const d = DEFAULT_CREDITS_SETTINGS
  const currency = typeof o.currency === 'string' && o.currency.trim() ? o.currency.trim().slice(0, 24) : d.currency
  return {
    enabled: bool(o.enabled, d.enabled),
    since: typeof o.since === 'string' && !Number.isNaN(Date.parse(o.since)) ? o.since : null,
    currency,
    minRankId: typeof o.minRankId === 'number' && o.minRankId > 0 ? o.minRankId : null,
    rev: int(o.rev, 0, 0, 2 ** 31),
    config: normalizeCreditsConfig(o.config),
  }
}

/** Prüfung vor dem Speichern; null = in Ordnung */
export function creditsConfigError(c: CreditsConfig): string | null {
  const ids = new Set<string>()
  for (const e of c.events) {
    if (!e.title) return 'Jedes globale Event braucht einen Titel.'
    if (e.from > e.to) return `Globales Event „${e.title}“: Das Ende liegt vor dem Beginn.`
    if (e.factor <= 100) return `Globales Event „${e.title}“: Der Faktor muss über 100 % liegen.`
    if (ids.has(e.id)) return 'Zwei globale Events haben dieselbe Kennung.'
    ids.add(e.id)
  }
  const steps = new Set<number>()
  for (const st of c.promotion.bonus.steps) {
    if (steps.has(st.rankId)) return 'Jeder Rang steht nur einmal in den Stufen des Rang-Zuschlags.'
    steps.add(st.rankId)
  }
  const seen = new Set<string>()
  for (const b of c.roleBonus) {
    const k = `${b.kind}:${b.roleId ?? ''}`
    if (seen.has(k)) return 'Jede Rolle steht nur einmal in der Liste der Rollen-Zusätze.'
    seen.add(k)
  }
  return null
}

/** Kaufmännisch auf ganze Credits (0,5 → 1), robust gegen Gleitkomma-Reste wie 38,999999 */
export function roundCredits(x: number): number {
  const r = Math.round(Math.abs(x) * 1e6) / 1e6
  return Math.sign(x) * Math.floor(r + 0.5)
}

/** Bestes globales Event an diesem Tag für diesen Eventtyp (mehrere: der höchste Faktor gilt) */
export function bestGlobalEvent(events: readonly GlobalEvent[], day: string, type: EventType): GlobalEvent | null {
  let best: GlobalEvent | null = null
  for (const e of events) {
    if (day < e.from || day > e.to) continue
    if (e.types.length && !e.types.includes(type)) continue
    if (!best || e.factor > best.factor) best = e
  }
  return best
}

export interface OperationCreditInput {
  type: EventType
  /** Tag des Einsatzes, YYYY-MM-DD (Berlin) */
  day: string
  /** Teilgenommen (Zeile in participation) */
  participated: boolean
  /** Gutgeschriebene Stunden nach Staffel und Rechenregel */
  hours: number
  /** Offduty ohne „Offduty-Zeiten werten“ */
  offDutyOff: boolean
  roleId: number | null
  builder: boolean
  zeus: boolean
}

export interface CreditPart {
  source: 'participation' | 'event' | 'role'
  amount: number
  note: string
}

const fmtNum = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')

/**
 * Abrechnung eines Einsatzes für eine Person: Teilnahme (Stunden × Satz), Aufschlag eines globalen Events und
 * Rollen-Zusätze (% auf die Teilnahme oder fester Betrag). Ein abgeschalteter Eventtyp bringt nichts.
 */
export function operationCredits(cfg: CreditsConfig, x: OperationCreditInput, roleName: (id: number) => string = id => `Rolle ${id}`): CreditPart[] {
  if (!cfg.types[x.type]) return []
  const rate = cfg.rates[x.type]
  const raw = x.participated && !x.offDutyOff ? Math.max(0, x.hours) * rate : 0
  const out: CreditPart[] = []
  if (cfg.sources.participation && raw > 0) {
    out.push({ source: 'participation', amount: roundCredits(raw), note: `${fmtNum(x.hours)} h × ${rate}` })
  }
  const ev = cfg.sources.event && raw > 0 ? bestGlobalEvent(cfg.events, x.day, x.type) : null
  if (ev) {
    const amount = roundCredits(raw * (ev.factor - 100) / 100)
    if (amount) out.push({ source: 'event', amount, note: `${ev.title} (${ev.factor} %)` })
  }
  if (cfg.sources.role) {
    let sum = 0
    const names: string[] = []
    for (const b of cfg.roleBonus) {
      const hit = b.kind === 'role' ? x.participated && b.roleId != null && b.roleId === x.roleId : b.kind === 'builder' ? x.builder : x.zeus
      if (!hit) continue
      const v = b.mode === 'pct' ? raw * b.value / 100 : b.value
      if (v <= 0) continue
      sum += v
      names.push(b.kind === 'role' ? roleName(b.roleId!) : b.kind === 'builder' ? 'Missionsbauer' : 'Zeus')
    }
    const amount = roundCredits(sum)
    if (amount) out.push({ source: 'role', amount, note: names.join(', ') })
  }
  return out
}

/** Stand je Einsatz für die Serie: teilgenommen, entschuldigt (pausiert) oder unentschuldigt (bricht ab) */
export type StreakMark = 'present' | 'excused' | 'unexcused'

/**
 * Serien: Einsätze eines Eventtyps in zeitlicher Reihenfolge; jede volle Serie von `n(op)` Teilnahmen bringt einen
 * Bonus und beginnt danach von vorn. Unentschuldigtes Fehlen setzt zurück, entschuldigtes pausiert. Liefert die Einsätze,
 * an denen eine Serie voll wurde. `n` kommt je Einsatz aus seinem Regelstand (0 = keine Serie).
 */
export function streakHits<T extends { mark: StreakMark }>(seq: readonly T[], n: (item: T) => number): T[] {
  const hits: T[] = []
  let count = 0
  for (const item of seq) {
    if (item.mark === 'unexcused') {
      count = 0
      continue
    }
    if (item.mark === 'excused') continue
    count++
    const need = n(item)
    if (need > 0 && count >= need) {
      hits.push(item)
      count = 0
    }
  }
  return hits
}

/** Betrag beim Erreichen eines Rangs */
export function promotionCredits(cfg: CreditsConfig, rankId: number): number {
  if (!cfg.sources.promotion) return 0
  return cfg.promotion.ranks[String(rankId)] ?? cfg.promotion.default
}

/**
 * Dauerhafter Rang-Zuschlag (WUN-70) für einen Rang: Stufen gelten ab ihrem Rang für alle höheren in der Rangfolge
 * (`keyOf` = Rangfolge-Schlüssel wie in der Mitgliederliste). Mehrere erreichte Stufen: höchste oder Summe.
 * Liefert den Prozentsatz und die maßgebliche Stufe (bei Summe die höchste erreichte); 0 ohne Stufe oder abgeschaltet.
 */
export function rankBonusPct(cfg: CreditsConfig, rankKey: number | null | undefined, keyOf: (rankId: number) => number | undefined): { pct: number, step: RankBonusStep | null } {
  const b = cfg.promotion.bonus
  if (!cfg.sources.rankBonus || rankKey == null || !b.steps.length) return { pct: 0, step: null }
  const hit = b.steps
    .map(st => ({ st, key: keyOf(st.rankId) }))
    .filter((x): x is { st: RankBonusStep, key: number } => x.key != null && rankKey >= x.key && x.st.pct > 0)
    .sort((a, z) => a.key - z.key)
  if (!hit.length) return { pct: 0, step: null }
  const top = hit[hit.length - 1]!.st
  if (b.stack === 'sum') return { pct: hit.reduce((a, x) => a + x.st.pct, 0), step: top }
  return { pct: Math.max(...hit.map(x => x.st.pct)), step: hit.reduce((a, x) => (x.st.pct > a.pct ? x.st : a), top) }
}

/** Grundlage des Zuschlags: Summe der eingeschalteten Quellen; Prozentsatz darauf, kaufmännisch gerundet */
export function rankBonusAmount(cfg: CreditsConfig, pct: number, amounts: Partial<Record<CreditSource, number>>): { base: number, amount: number } {
  if (pct <= 0) return { base: 0, amount: 0 }
  let base = 0
  for (const k of RANK_BONUS_BASES) {
    if (!cfg.promotion.bonus.applies[k]) continue
    for (const src of RANK_BONUS_SOURCES[k]) base += Math.max(0, amounts[src] ?? 0)
  }
  return { base, amount: roundCredits(base * pct / 100) }
}

/** Verfügbar = Kontostand minus offene Vormerkungen */
export const availableCredits = (balance: number, held: number) => balance - held

/** 1234 → „1.234“, -50 → „−50“ */
export function formatCredits(n: number, opts: { sign?: boolean } = {}): string {
  const s = new Intl.NumberFormat('de-DE').format(Math.abs(n))
  if (n < 0) return `−${s}`
  return opts.sign && n > 0 ? `+${s}` : s
}

/** Konto ab Rang: Person (kein Platzhalter), nicht entlassen, Rang mindestens wie die Einstellung */
export function creditAccountEligible(m: { kind: string, discharged: boolean, rankKey: number | null }, minKey: number | null): boolean {
  if (m.kind !== 'person' || m.discharged || m.rankKey == null || m.rankKey < 0) return false
  return minKey == null || m.rankKey >= minKey
}

/** Bezug eines Einsatzes in credit_entry.ref */
export const opRef = (operationId: number) => `op:${operationId}`
export function opOfRef(ref: string): number | null {
  const m = /^op:(\d+)$/.exec(ref)
  return m ? Number(m[1]) : null
}
