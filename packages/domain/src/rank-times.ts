/**
 * Beförderungszeiten aus der Ø Missionsdauer (Demo `missionStats`, `rankDays`; Lexikon 05 und später 06.4):
 * Regulär = +KI ÷ Ø Missionsdauer × 7 Tage, Mindestens = Regulär × Faktor; feste Tage ersetzen die Formel.
 */

export interface DurationSample {
  type: 'main_event' | 'off_duty' | 'drill' | 'training'
  durationHours: number | null
  offDutyCounted: boolean
}

export interface MissionStats {
  /** Ø Missionsdauer in Stunden; 0 ohne Werte */
  avg: number
  n: number
  mainEvents: number
  countedOffDuties: number
}

/** Mittelwert der Missionsdauer: alle Hauptevents und gewerteten Offduties mit Dauer > 0 */
export function missionStats(ops: readonly DurationSample[]): MissionStats {
  let n = 0
  let sum = 0
  let mainEvents = 0
  let countedOffDuties = 0
  for (const o of ops) {
    const d = o.durationHours ?? 0
    if (!(d > 0)) continue
    if (o.type === 'main_event') mainEvents++
    else if (o.type === 'off_duty' && o.offDutyCounted) countedOffDuties++
    else continue
    n++
    sum += d
  }
  return { avg: n ? sum / n : 0, n, mainEvents, countedOffDuties }
}

export interface RankTimeRow {
  /** +KI in Stunden */
  kiHours: number
  /** Faktor auf die reguläre Zeit; null = „/“ (unabhängig von der Zeit) */
  minTimeFactor: number | null
  fixedMinDays: number | null
  fixedRegularDays: number | null
}

export interface RankDays {
  min: number | null
  reg: number | null
  fixed: boolean
}

/** Mindest- und Regulärzeit in Tagen; null = ohne Zeitvorgabe („/“ oder kein Mittelwert) */
export function rankDays(row: RankTimeRow, avg: number): RankDays | null {
  const raw = avg > 0 ? (row.kiHours || 0) / avg * 7 : null
  const reg = row.fixedRegularDays ?? (row.minTimeFactor != null && raw != null ? Math.round(raw) : null)
  const min = row.fixedMinDays ?? (row.minTimeFactor != null && raw != null ? Math.round(raw * row.minTimeFactor) : null)
  if (reg == null && min == null) return null
  return { min, reg, fixed: row.fixedMinDays != null || row.fixedRegularDays != null }
}

/** „12 / 18“, „— / 18“ oder „/“ wie in der Rangordnung der Demo */
export function rankDaysText(d: RankDays | null): string {
  return d ? `${d.min ?? '—'} / ${d.reg ?? '—'}` : '/'
}
