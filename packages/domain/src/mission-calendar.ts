/*
 * Kalender zur Missionsvorplanung (WUN-49, 02.3 Kalender): Missionsbauer tragen geplante Missionen ein, wer das Recht
 * „Missionsvorplanung“ (mission.plan) hat, genehmigt, verschiebt, tauscht und legt Sperrtage an. Echte Missionen
 * erscheinen automatisch. Entscheidungen thehairy 13.12.2026:
 * - Hauptzeus ist der Missionsverantwortliche (kein eigenes Feld).
 * - Sperrtage legt nur die Vorplanung an; sie sperren den ganzen Tag.
 * - Nichts aus dem bisherigen Blatt importieren.
 * - Mehrere Einträge pro Tag, aber ohne zeitliche Überschneidung (Beginn/Ende je Eintrag, Standard 19–23 Uhr).
 * - Vergangenes farbig: Grün durchgeführt, Rot nicht durchgeführt/abgebrochen, Blau geplant (nie Mission geworden).
 * - Wie weit vorgeplant werden darf, stellt ein Superuser ein (setting missionCalendar, Missionen › Einstellungen).
 *
 * Zeiten sind Berliner Ortszeit. Liegt das Ende vor oder gleich dem Beginn, endet der Eintrag am nächsten Tag
 * (z. B. 20:00–00:30), wie bei Missionen.
 */
import type { EventType } from './missions/event.ts'
import { mayUseMissionType } from './permissions.ts'
import { addDays } from './members.ts'
import { parseTime } from './time.ts'

export const MISSION_CALENDAR_SETTING = 'missionCalendar'
export const PLAN_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const
export type PlanStatus = typeof PLAN_STATUSES[number]
export const PLAN_STATUS_LABEL: Record<PlanStatus, string> = { pending: 'Beantragt', approved: 'Genehmigt', rejected: 'Abgelehnt', cancelled: 'Abgesagt' }

/** Arten wie bei Missionen (für Eingabeprüfung) */
export const PLAN_TYPE_KEYS = ['main_event', 'off_duty', 'drill', 'training'] as const satisfies readonly EventType[]

export const PLAN_DEFAULT_START = '19:00'
export const PLAN_DEFAULT_END = '23:00'
/** Ohne gespeicherte Grenze: so viele Tage ab heute planbar */
export const PLAN_FALLBACK_DAYS = 90

export const PLAN_LIMITS = { title: 120, comment: 1000, mapName: 128, note: 500, blockLabel: 64, blockNote: 256 } as const

export interface MissionCalendarSettings {
  /** Bis zu diesem Tag (einschließlich) darf vorgeplant werden; null = PLAN_FALLBACK_DAYS ab heute */
  until: string | null
}

const ISO = /^\d{4}-\d{2}-\d{2}$/

export function isIsoDay(v: unknown): v is string {
  if (typeof v !== 'string' || !ISO.test(v)) return false
  const d = new Date(`${v}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

export function normalizeMissionCalendarSettings(raw: unknown): MissionCalendarSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return { until: isIsoDay(r.until) ? r.until : null }
}

/* ── Tage ─────────────────────────────────────────────────────────────────── */

const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`)

/** Kalenderwoche nach ISO 8601 */
export function isoWeek(day: string): number {
  const d = new Date(dayMs(day))
  const wd = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - wd + 3)
  const firstThu = new Date(Date.UTC(d.getUTCFullYear(), 0, 4))
  return 1 + Math.round(((d.getTime() - firstThu.getTime()) / 864e5 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7)
}

/** Wirksame Freigabegrenze */
export function planUntil(s: MissionCalendarSettings, today: string): string {
  return s.until ?? addDays(today, PLAN_FALLBACK_DAYS)
}

/* ── Zeiten ───────────────────────────────────────────────────────────────── */

export function minutesOf(t: string): number | null {
  const p = parseTime(t)
  return p ? p.hour * 60 + p.minute : null
}

/** Zeitraum als „Ortsminuten“ seit 1970 (ohne Zeitzone, nur zum Vergleichen); Ende ≤ Beginn = nächster Tag */
export function localRange(day: string, start: string, end: string): [number, number] | null {
  const a = minutesOf(start)
  const b = minutesOf(end)
  if (a === null || b === null || a === b) return null
  const base = dayMs(day) / 60_000
  return [base + a, base + b + (b <= a ? 1440 : 0)]
}

export const rangesOverlap = (x: readonly [number, number], y: readonly [number, number]) => x[0] < y[1] && y[0] < x[1]

/** „19:00–23:00“ */
export const timeSpan = (start: string, end: string) => `${start}–${end}`

/* ── Belegung ─────────────────────────────────────────────────────────────── */

/** Etwas, das Zeit im Kalender belegt: Eintrag, beantragte Verschiebung oder Mission */
export interface PlanOccupant {
  /** z. B. „p12“ (Eintrag), „m40“ (Mission ohne Eintrag), „c12“ (beantragte Verschiebung von Eintrag 12) */
  key: string
  /** Eintrag, zu dem das gehört (null bei Missionen ohne Eintrag) */
  planId: number | null
  label: string
  range: [number, number]
}

/** Alle Belegungen, die sich mit dem Zeitraum überschneiden; `skipPlanId` lässt den eigenen Eintrag (und seine Verschiebung) aus */
export function findClashes(occ: readonly PlanOccupant[], range: [number, number], skipPlanIds: readonly number[] = []): PlanOccupant[] {
  return occ.filter(o => !(o.planId !== null && skipPlanIds.includes(o.planId)) && rangesOverlap(o.range, range))
}

export function clashMessage(list: readonly PlanOccupant[]): string {
  return `Überschneidung mit ${list.map(o => o.label).join(', ')}. Bitte eine andere Zeit wählen.`
}

/* ── Prüfen ───────────────────────────────────────────────────────────────── */

export interface SlotCheck {
  day: string
  start: string
  end: string
}

export interface SlotContext {
  today: string
  until: string
  blockedDays: ReadonlySet<string>
  occupants: readonly PlanOccupant[]
  /** Diese Einträge zählen nicht als Belegung (der eigene, beim Tausch beide) */
  skipPlanIds?: readonly number[]
}

/** Fehlertext oder null, wenn der Zeitraum planbar ist. Die Freigabegrenze gilt auch für die Vorplanung (Annahme). */
export function slotError(c: SlotCheck, ctx: SlotContext): string | null {
  if (!isIsoDay(c.day)) return 'Bitte ein gültiges Datum wählen.'
  const range = localRange(c.day, c.start, c.end)
  if (!range) return 'Bitte Beginn und Ende angeben (Ende ungleich Beginn).'
  if (c.day < ctx.today) return 'Der Tag liegt in der Vergangenheit.'
  if (c.day > ctx.until) return `Vorplanung ist nur bis ${germanDay(ctx.until)} freigegeben.`
  if (ctx.blockedDays.has(c.day)) return 'An diesem Tag ist ein Sperrtag.'
  const clashes = findClashes(ctx.occupants, range, ctx.skipPlanIds)
  return clashes.length ? clashMessage(clashes) : null
}

/* ── Rechte ───────────────────────────────────────────────────────────────── */

export interface PlanViewer {
  id: number
  permissions: readonly string[]
  isSuperuser?: boolean
}

export const canPlanMissions = (v: PlanViewer) => !!v.isSuperuser || v.permissions.includes('mission.plan')
export const canRequestPlans = (v: PlanViewer) => canPlanMissions(v) || v.permissions.includes('mission.create')
export const mayPlanType = (v: PlanViewer, type: EventType) => !!v.isSuperuser || canPlanMissions(v) || mayUseMissionType(v.permissions, type)

export interface PlanPeople {
  createdById: number | null
  mainZeusId: number | null
  builderId: number | null
}

/** Eigener Eintrag: angelegt, Hauptzeus oder Missionsbauer */
export const ownsPlan = (v: { id: number }, p: PlanPeople) => [p.createdById, p.mainZeusId, p.builderId].includes(v.id)

/* ── Vergangenes ──────────────────────────────────────────────────────────── */

/** Vergangene Einträge (Wunsch thehairy 13.12.2026): Grün durchgeführt, Rot nicht durchgeführt/abgebrochen, Blau geplant */
export type PastKind = 'done' | 'aborted' | 'failed' | 'planned'
export const PAST_KIND_LABEL: Record<PastKind, string> = { done: 'Durchgeführt', aborted: 'Abgebrochen', failed: 'Nicht durchgeführt', planned: 'Geplant' }

export interface OutcomeInput {
  day: string
  /** Eintrag (null = Mission ohne Eintrag) */
  status: PlanStatus | null
  mission: { status: string, aborted: boolean } | null
}

/** Ergebnis eines vergangenen Termins; null = noch nicht vorbei bzw. nie genehmigt */
export function pastKind(x: OutcomeInput, today: string): PastKind | null {
  if (x.day >= today) return null
  if (x.status === 'pending' || x.status === 'rejected') return null
  if (x.status === 'cancelled') return 'failed'
  if (!x.mission) return 'planned'
  if (x.mission.status === 'cancelled') return 'failed'
  if (x.mission.aborted) return 'aborted'
  if (x.mission.status === 'draft' || x.mission.status === 'rejected' || x.mission.status === 'pending_approval') return 'planned'
  return 'done'
}

/* ── Statistik ────────────────────────────────────────────────────────────── */

export type PlanStatKind = 'done' | 'aborted' | 'cancelled' | 'noMission' | 'upcoming' | 'pending'
export const PLAN_STAT_COLUMNS: readonly { key: PlanStatKind | 'builder', label: string }[] = [
  { key: 'done', label: 'Durchgeführt' },
  { key: 'aborted', label: 'Abgebrochen' },
  { key: 'cancelled', label: 'Abgesagt' },
  { key: 'noMission', label: 'Ohne Mission' },
  { key: 'upcoming', label: 'Kommt' },
  { key: 'pending', label: 'Beantragt' },
  { key: 'builder', label: 'Als Bauer' },
]

export interface PlanStatItem {
  day: string
  type: EventType
  zeus: string | null
  builder: string | null
  kind: PlanStatKind
}

export interface PlanStatRow {
  name: string
  done: number
  aborted: number
  cancelled: number
  noMission: number
  upcoming: number
  pending: number
  builder: number
  total: number
}

/** Kennzahl eines Termins für die Statistik je Hauptzeus */
export function statKind(x: OutcomeInput, today: string): PlanStatKind | null {
  if (x.status === 'rejected') return null
  if (x.status === 'pending') return 'pending'
  const past = pastKind(x, today)
  if (past === 'done') return 'done'
  if (past === 'aborted') return 'aborted'
  if (past === 'failed') return 'cancelled'
  if (past === 'planned') return 'noMission'
  if (x.status === 'cancelled' || x.mission?.status === 'cancelled') return 'cancelled'
  return 'upcoming'
}

/** Statistik je Hauptzeus (und „Als Bauer“, wenn Bauer ≠ Hauptzeus), sortiert nach Anzahl */
export function planStats(items: readonly PlanStatItem[]): PlanStatRow[] {
  const rows = new Map<string, PlanStatRow>()
  const row = (name: string) => {
    let r = rows.get(name)
    if (!r) rows.set(name, r = { name, done: 0, aborted: 0, cancelled: 0, noMission: 0, upcoming: 0, pending: 0, builder: 0, total: 0 })
    return r
  }
  for (const it of items) {
    if (it.zeus) {
      const r = row(it.zeus)
      r[it.kind]++
      r.total++
    }
    if (it.builder && it.builder !== it.zeus && it.kind !== 'pending') row(it.builder).builder++
  }
  return [...rows.values()].sort((a, b) => b.total - a.total || b.builder - a.builder || a.name.localeCompare(b.name, 'de'))
}

/* ── Anzeige ──────────────────────────────────────────────────────────────── */

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
export const WEEKDAYS_SHORT = WD

/** „Sa. 09.01.2027“ */
export function germanDay(day: string): string {
  const d = new Date(dayMs(day))
  return `${WD[d.getUTCDay()]}. ${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}`
}
