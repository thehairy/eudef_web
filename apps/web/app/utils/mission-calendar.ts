/* Kalender zur Missionsvorplanung (WUN-49): gemeinsame Typen und Helfer für Seite und Bausteine */
import { EVENT_TYPES, type EventType, germanDay, isoWeek, type PastKind } from '@eudef/domain'
import type { CalItem } from '../../server/lib/mission-calendar'

export type { CalItem }

export interface CalBlock { id: number, day: string, label: string, note: string }
export interface CalLists {
  maps: { id: number, name: string }[]
  loadouts: { id: number, name: string }[]
  members: { id: number, name: string | null }[]
}
export interface CalData {
  today: string
  until: string
  untilSet: boolean
  items: CalItem[]
  blocks: CalBlock[]
  stats: import('@eudef/domain').PlanStatItem[]
  can: { plan: boolean, request: boolean, superuser: boolean, training: boolean, drill: boolean }
  lists: CalLists | null
}

export const typeColor = (t: EventType | string) => EVENT_TYPES.find(x => x.key === t)?.color ?? '#7C8595'
export const typeLabel = (t: EventType | string) => EVENT_TYPES.find(x => x.key === t)?.label ?? t

/** Farbe vergangener Termine: Grün durchgeführt, Rot nicht durchgeführt/abgebrochen, Blau geplant */
export const PAST_COLOR: Record<PastKind, string> = {
  done: 'var(--ok-text)',
  aborted: 'var(--danger-text)',
  failed: 'var(--danger-text)',
  planned: 'var(--accent-text)',
}

export const isLiveItem = (i: CalItem) => i.status === 'pending' || i.status === 'approved' || (i.status === null && i.mission?.status !== 'cancelled')

/** Chip-Text und Variante zum Stand eines Termins */
export function statusOf(i: CalItem, today: string): { text: string, variant: 'ok' | 'pending' | 'reserve' | 'muted' | 'dim' | 'danger' | 'free' } {
  if (i.masked) return { text: 'Angefragt', variant: 'dim' }
  if (i.past) {
    const t = { done: 'Durchgeführt', aborted: 'Abgebrochen', failed: 'Nicht durchgeführt', planned: 'Geplant' }[i.past]
    return { text: t, variant: i.past === 'done' ? 'free' : i.past === 'planned' ? 'ok' : 'danger' }
  }
  if (i.missionId) {
    if (i.mission?.status === 'cancelled') return { text: 'Mission abgesagt', variant: 'danger' }
    return { text: i.eventNo ? `Mission #${i.eventNo}` : 'Mission', variant: 'ok' }
  }
  if (i.change) return { text: i.change.kind === 'move' ? 'Verschiebung beantragt' : 'Tausch beantragt', variant: 'pending' }
  if (i.status === 'approved') return { text: i.day < today ? 'Geplant' : 'Genehmigt', variant: 'free' }
  if (i.status === 'pending') return { text: 'Beantragt', variant: 'pending' }
  if (i.status === 'rejected') return { text: 'Abgelehnt', variant: 'danger' }
  return { text: 'Abgesagt', variant: 'dim' }
}

export const kwOf = (day: string) => isoWeek(day)
export const calDay = (day: string) => germanDay(day)

export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

export function addDaysIso(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Wochen (Mo–So) für die Monatsansicht */
export function monthWeeks(month: string): string[][] {
  const first = `${month}-01`
  const wd = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7
  let d = addDaysIso(first, -wd)
  const weeks: string[][] = []
  for (let w = 0; w < 6; w++) {
    const week: string[] = []
    for (let i = 0; i < 7; i++, d = addDaysIso(d, 1)) week.push(d)
    if (w >= 4 && week[0]!.slice(0, 7) !== month) break
    weeks.push(week)
  }
  return weeks
}

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}
/** Ortsminuten für die Überschneidungsprüfung im Formular (wie localRange in @eudef/domain) */
export function rangeOf(day: string, start: string, end: string): [number, number] | null {
  if (!/^\d{1,2}:\d{2}$/.test(start) || !/^\d{1,2}:\d{2}$/.test(end)) return null
  const a = toMin(start)
  const b = toMin(end)
  if (a === b) return null
  const base = Date.parse(`${day}T00:00:00Z`) / 60_000
  return [base + a, base + b + (b <= a ? 1440 : 0)]
}

/** Was belegt der Kalender, aus Sicht der Seite (Vorschau im Formular; der Server prüft verbindlich) */
export function busyOf(items: readonly CalItem[]): { key: string, planId: number | null, label: string, range: [number, number] }[] {
  const out: { key: string, planId: number | null, label: string, range: [number, number] }[] = []
  for (const i of items) {
    if (!isLiveItem(i) || (i.past && i.status !== 'pending')) continue
    const r = rangeOf(i.day, i.start, i.end)
    if (r) out.push({ key: i.key, planId: i.planId, label: i.masked ? `einem Antrag ${i.start}–${i.end}` : `„${i.title}“ ${i.start}–${i.end}`, range: r })
    if (i.change?.kind === 'move') {
      const c = rangeOf(i.change.day, i.change.start, i.change.end)
      if (c) out.push({ key: `c${i.planId}`, planId: i.planId, label: `„${i.title}“ ${i.change.start}–${i.change.end} (beantragte Verschiebung)`, range: c })
    }
  }
  return out
}
