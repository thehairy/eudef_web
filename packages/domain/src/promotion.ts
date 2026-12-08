/**
 * Beförderungsstand (Demo `promoInfo`, `rankLock`, `lbReady`; Lexikon 05, 06.4, 06.6).
 * Reine Regeln: Der Server liefert Stunden, Stichtag, Rangsperren und den nächsten Rang.
 */
import { addDays } from './members.ts'
import { type RankDays, rankDays, type RankTimeRow } from './rank-times.ts'

export type PromotionStatus = 'faellig' | 'ernennung' | 'pruefen' | 'bald' | 'arbeit' | 'ende'

export const PROMOTION_STATUS_LABEL: Record<PromotionStatus, string> = {
  faellig: 'BEFÖRDERUNG FÄLLIG',
  ernennung: 'ERNENNUNG MÖGLICH',
  pruefen: 'PRÜFEN',
  bald: 'AB',
  arbeit: 'IN ARBEIT',
  ende: 'ENDRANG',
}

export interface NextRankRow extends RankTimeRow {
  name: string
  kiTotalHours: number
  leadHours: number
  platoonLeadHours: number
  missionSupportHours: number
  appointment: boolean
  extraRequirement: string
  func: string
}

export interface PromotionHours {
  /** KI-Anteil seit der letzten Beförderung (ohne zurückgehaltene Stunden); null ohne Stichtag */
  step: number | null
  /** Einsatzzeit je Bereich: KI gesamt, Führung, Zugführung, Missionsunterstützung */
  ki: number
  lead: number
  platoonLead: number
  missionSupport: number
}

/** Die vier Bereiche der Beförderungsvoraussetzungen (Spalten der Rangtabelle) */
export type PromotionAreaKey = 'ki' | 'lead' | 'platoonLead' | 'missionSupport'

/** Kürzel und Name der Bereiche, wie sie in 06.2 Bereiche gepflegt sind */
export type PromotionAreaLabels = Record<PromotionAreaKey, { code: string, name: string }>

/** Bezeichnungen aus der Demo; nur, wenn ein Bereich fehlt */
export const DEFAULT_PROMOTION_AREA_LABELS: PromotionAreaLabels = {
  ki: { code: 'KI', name: 'Kern-Infanterie' },
  lead: { code: 'Fhr', name: 'Führung allgemein' },
  platoonLead: { code: 'ZgF', name: 'Zugführung' },
  missionSupport: { code: 'MSupp', name: 'Missionsunterstützung' },
}

/** Kurzbezeichnungen der Voraussetzungen: „+KI“, „ΣKI“, „Fhr“, „ZgF“, „MSupp“ – mit den Kürzeln aus 06.2 */
export function promotionReqTags(labels: PromotionAreaLabels = DEFAULT_PROMOTION_AREA_LABELS) {
  return { step: `+${labels.ki.code}`, total: `Σ${labels.ki.code}`, lead: labels.lead.code, platoonLead: labels.platoonLead.code, missionSupport: labels.missionSupport.code }
}

export interface RankLockInput {
  until: number
  noEarly: boolean
  /** Stichtag der letzten Beförderung beim Verhängen */
  lastPromotionOn: string | null
  revoked: boolean
}

export interface RankLockState {
  /** Ende der längsten laufenden Rangsperre (ms), 0 = keine */
  until: number
  /** „keine vorzeitige Beförderung“: gilt, solange der Stichtag seit dem Verhängen gleich ist */
  noEarly: boolean
}

/** Laufende Rangsperren (E8): längste gilt; „nur reguläre Zeit“ bis zur nächsten Beförderung */
export function rankLockState(locks: readonly RankLockInput[], lastPromotionOn: string | null, now: number): RankLockState {
  let until = 0
  let noEarly = false
  for (const l of locks) {
    if (l.revoked) continue
    if (l.until > now && l.until > until) until = l.until
    if (l.noEarly && (l.lastPromotionOn ?? '') === (lastPromotionOn ?? '')) noEarly = true
  }
  return { until, noEarly }
}

export interface PromotionRequirement {
  short: string
  /** Kürzel ohne Werte („+KI“, „T“) */
  tag?: string
  label: string
  met: boolean
  manual: boolean
  /** Fehlende Tage zählen nicht als „in Arbeit“ */
  days?: boolean
  /** Messbare Anforderung: erreicht / gefordert (h, Tage oder Anzahl) */
  have?: number | null
  need?: number
  unit?: 'h' | 'd' | 'n'
}

export interface PromotionInfo {
  next: string | null
  reqs: PromotionRequirement[]
  status: PromotionStatus
  appointment: boolean
  /** Frühestes und reguläres Datum (ISO), null = — */
  earliest: string | null
  regular: string | null
  /** Rangsperre bis (ISO-Tag), null = keine */
  lockedUntil: string | null
  func: string
}

const r1 = (n: number) => Math.round(n * 10) / 10
const de = (n: number) => String(r1(n)).replace('.', ',')

/** Ganze Tage von `from` bis `to` (ISO-Tage) */
export function daysBetween(from: string, to: string): number {
  return Math.floor((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5)
}

/** Eingaben für den Stand der nächsten Beförderung */
export interface PromotionInfoInput {
  next: NextRankRow | null
  hours: PromotionHours
  lastPromotionOn: string | null
  today: string
  avgMissionHours: number
  lock: RankLockState
  /** ms → ISO-Tag (Europe/Berlin) */
  dayOf: (ms: number) => string
  /** Kürzel und Namen der Bereiche aus 06.2 */
  labels?: PromotionAreaLabels
  /** Anwärter-Bewertung (AAR Schritt 7): gewertete Events im aktuellen Rang, gefordert laut Rang */
  candidate?: { have: number, need: number } | null
  /** Mindest-/Regulärzeit (austauschbar je Version der Rechenregel „Beförderung“) */
  rankDays?: typeof rankDays
}

/**
 * Stand der nächsten Beförderung. Status: fällig (alles erfüllt), Ernennung (Rang ohne Zeitvorgabe/mit Ernennung),
 * prüfen (Zusatzanforderung von Hand), bald (nur die Tage fehlen), in Arbeit, Endrang.
 */
export function promotionInfo(input: PromotionInfoInput): PromotionInfo {
  const { next: nx, hours: h, lock } = input
  const lockedUntil = lock.until ? input.dayOf(lock.until) : null
  if (!nx) return { next: null, reqs: [], status: 'ende', appointment: false, earliest: null, regular: null, lockedUntil, func: '' }
  const dd: RankDays | null = (input.rankDays ?? rankDays)(nx, input.avgMissionHours)
  const days = input.lastPromotionOn ? daysBetween(input.lastPromotionOn, input.today) : null
  const reqs: PromotionRequirement[] = []
  const R = (short: string, label: string, have: number | null, need: number, unit: 'h' | 'd' | 'n') => {
    reqs.push({
      short: `${short} ${have == null ? '—' : unit === 'h' ? de(have) : have}/${String(need).replace('.', ',')}`,
      tag: short,
      label,
      met: have != null && have >= need,
      manual: false,
      have,
      need,
      unit,
      ...(unit === 'd' ? { days: true } : {}),
    })
  }
  const L = input.labels ?? DEFAULT_PROMOTION_AREA_LABELS
  const tag = promotionReqTags(L)
  if (nx.kiHours) R(tag.step, `${L.ki.name} seit letzter Beförderung (h)`, h.step, nx.kiHours, 'h')
  if (nx.kiTotalHours) R(tag.total, `${L.ki.name} gesamt (h)`, h.ki, nx.kiTotalHours, 'h')
  if (nx.leadHours) R(tag.lead, `${L.lead.name} (h)`, h.lead, nx.leadHours, 'h')
  if (nx.platoonLeadHours) R(tag.platoonLead, `${L.platoonLead.name} (h)`, h.platoonLead, nx.platoonLeadHours, 'h')
  if (nx.missionSupportHours) R(tag.missionSupport, `${L.missionSupport.name} (h)`, h.missionSupport, nx.missionSupportHours, 'h')
  if (input.candidate && input.candidate.need > 0) R('AE', 'Gewertete Anwärter-Events', input.candidate.have, input.candidate.need, 'n')
  const dMin = dd ? (lock.noEarly && dd.reg != null ? dd.reg : dd.min) : null
  if (dMin) R('T', lock.noEarly ? 'Tage seit letzter Beförderung (Sanktion: nur reguläre Zeit)' : 'Tage seit letzter Beförderung', days, dMin, 'd')
  if (lockedUntil) reqs.push({ short: `🔒 bis ${fmtDay(lockedUntil)}`, label: `Rangsperre (Sanktion) bis ${fmtDay(lockedUntil)}`, met: false, manual: false })
  /* „4h …“ ist eine Stundenangabe aus der alten Tabelle, keine Zusatzanforderung */
  const manual = nx.extraRequirement && !/^\d+h /.test(nx.extraRequirement) ? nx.extraRequirement : ''
  if (manual) reqs.push({ short: `✎ ${manual}`, label: `Zusätzlich prüfen: ${manual}`, met: false, manual: true })
  const meas = reqs.filter(q => !q.manual)
  const allMet = meas.every(q => q.met)
  const onlyDays = !allMet && meas.every(q => q.met || q.days)
  const status: PromotionStatus = allMet ? (nx.appointment ? 'ernennung' : manual ? 'pruefen' : 'faellig') : onlyDays ? 'bald' : 'arbeit'
  const lp = input.lastPromotionOn
  let earliest: string | null = null
  if (lp && dd && dMin != null) {
    earliest = addDays(lp, dMin)
    if (lockedUntil && lockedUntil > earliest) earliest = lockedUntil
  }
  else if (lockedUntil) earliest = lockedUntil
  const regular = lp && dd && dd.reg != null ? addDays(lp, dd.reg) : null
  return { next: nx.name, reqs, status, appointment: nx.appointment, earliest, regular, lockedUntil, func: nx.func }
}

function fmtDay(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}.${m}.${y}`
}

/** Chip-Text zum Status (AB 12.03.2027 bei „bald“) */
export function promotionChip(info: Pick<PromotionInfo, 'status' | 'earliest'>): string {
  if (info.status === 'bald') return info.earliest ? `AB ${fmtDay(info.earliest)}` : 'BALD'
  return PROMOTION_STATUS_LABEL[info.status]
}

/* ------------------------------------------------------------------ Arten (ZR-16) */

export type PromotionKind = 'regular' | 'extraordinary' | 'demotion'

export const PROMOTION_KIND_LABEL: Record<PromotionKind, string> = {
  regular: 'Beförderung',
  extraordinary: 'Außerordentliche Beförderung',
  demotion: 'Degradierung',
}

/** Fehlertext oder null: Begründung Pflicht bei außerordentlich und Degradierung; Richtung muss passen */
export function promotionKindError(kind: PromotionKind, input: { reason: string, fromKey: number | null, toKey: number, sameRank: boolean }): string | null {
  if (input.sameRank) return 'Die Person hat diesen Rang bereits.'
  if (kind !== 'regular' && !input.reason.trim()) return kind === 'demotion' ? 'Bitte eine Begründung für die Degradierung angeben.' : 'Bitte eine Begründung für die außerordentliche Beförderung angeben.'
  if (input.fromKey != null) {
    if (kind === 'demotion' && input.toKey > input.fromKey) return 'Eine Degradierung geht nur auf einen niedrigeren Rang.'
    if (kind !== 'demotion' && input.toKey < input.fromKey) return 'Für einen niedrigeren Rang bitte „Degradierung“ wählen.'
  }
  return null
}

/** Akteneintrag einer Beförderung bzw. Degradierung (Demo `promote`) */
export function promotionRecordText(kind: PromotionKind, input: { from: string, to: string, reason?: string, by?: string, label?: string }): string {
  const label = input.label ?? (kind === 'demotion' ? 'Degradierung' : kind === 'extraordinary' ? 'Außerordentliche Beförderung' : 'Beförderung')
  return `${label}: ${input.from} → ${input.to}${input.reason ? ` – ${input.reason}` : ''}${input.by ? ` · durch ${input.by}` : ''}`
}

/** Beförderungen nur bei Hauptevents und Manövern (AA-12, Demo `promoType`) */
export function promotionEventType(type: string): boolean {
  return type === 'main_event' || type === 'drill'
}

/* ------------------------------------------------------------------ Wechselregeln (ZR-06, 06.6) */

export interface CareerRuleInput {
  careerId: number
  sort: number
  minRankKey: number | null
  operationHours: number | null
  /** null = gesamt */
  operationAreaId: number | null
  trainingHours: number | null
  trainingAreaId: number | null
  serviceDays: number | null
}

/**
 * Laufbahnen, für die jemand die Wechselregeln erfüllt (nur Vorschlag). Nur höhere Laufbahnen (Reihenfolge),
 * nicht für Anwärter und Reservisten, Regeln ohne Bedingung zählen nicht.
 */
export function careerReadiness(input: {
  current: { careerId: number | null, sort: number | null, fixed: boolean }
  rankKey: number
  operation: ReadonlyMap<number, number>
  training: ReadonlyMap<number, number>
  serviceDays: number
  rules: readonly CareerRuleInput[]
}): number[] {
  if (input.current.fixed) return []
  const sum = (m: ReadonlyMap<number, number>) => [...m.values()].reduce((a, b) => a + b, 0)
  const cur = input.current.sort ?? -1
  return input.rules.filter((r) => {
    if (r.careerId === input.current.careerId || r.sort <= cur) return false
    const any = r.minRankKey != null || (r.operationHours ?? 0) > 0 || (r.trainingHours ?? 0) > 0 || (r.serviceDays ?? 0) > 0
    if (!any) return false
    if (r.minRankKey != null && input.rankKey < r.minRankKey) return false
    if ((r.operationHours ?? 0) > 0 && (r.operationAreaId == null ? sum(input.operation) : input.operation.get(r.operationAreaId) ?? 0) < r.operationHours!) return false
    if ((r.trainingHours ?? 0) > 0 && (r.trainingAreaId == null ? sum(input.training) : input.training.get(r.trainingAreaId) ?? 0) < r.trainingHours!) return false
    if ((r.serviceDays ?? 0) > 0 && input.serviceDays < r.serviceDays!) return false
    return true
  }).map(r => r.careerId)
}

/** „ab Hauptgefreiter · 60 h Einsatzzeit · 4 h Ausbildungszeit Fhr · 90 Tage Dienstzeit“ */
export function careerRuleText(r: CareerRuleInput, names: { rank: (key: number) => string, area: (id: number) => string }): string {
  const p: string[] = []
  if (r.minRankKey != null) p.push(`ab ${names.rank(r.minRankKey)}`)
  if ((r.operationHours ?? 0) > 0) p.push(`${String(r.operationHours).replace('.', ',')} h Einsatzzeit${r.operationAreaId == null ? '' : ` ${names.area(r.operationAreaId)}`}`)
  if ((r.trainingHours ?? 0) > 0) p.push(`${String(r.trainingHours).replace('.', ',')} h Ausbildungszeit${r.trainingAreaId == null ? '' : ` ${names.area(r.trainingAreaId)}`}`)
  if ((r.serviceDays ?? 0) > 0) p.push(`${r.serviceDays} Tage Dienstzeit`)
  return p.join(' · ')
}
