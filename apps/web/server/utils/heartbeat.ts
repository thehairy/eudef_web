/**
 * Lebenszeichen der Hintergrund-Jobs (server/tasks) für /api/health.
 * Nur im Speicher: Nach einem Neustart zählt die Startzeit, bis der Job das erste Mal gelaufen ist.
 */
export interface JobBeat {
  lastRun: Date | null
  lastOk: Date | null
  lastError: string | null
}

/** Job → erlaubte Zeit ohne erfolgreichen Lauf, bevor /api/health „degraded“ meldet */
export const JOB_LIMITS_MS: Record<string, number> = {
  'missions:autoassign': 5 * 60_000,
  'discord:outbox': 5 * 60_000,
  'sanctions:decay': 26 * 3_600_000,
  'privacy:retention': 26 * 3_600_000,
}

const startedAt = new Date()
const beats = new Map<string, JobBeat>()

/** Führt einen Job aus und merkt sich Zeitpunkt und Fehler. Fehler werden weitergereicht. */
export async function withHeartbeat<T>(job: string, run: () => Promise<T>): Promise<T> {
  const beat: JobBeat = beats.get(job) ?? { lastRun: null, lastOk: null, lastError: null }
  beats.set(job, beat)
  beat.lastRun = new Date()
  try {
    const result = await run()
    beat.lastOk = new Date()
    beat.lastError = null
    return result
  }
  catch (error) {
    beat.lastError = error instanceof Error ? error.message : String(error)
    console.error(`[${job}] fehlgeschlagen:`, error)
    throw error
  }
}

export interface JobHealth {
  name: string
  lastOk: string | null
  lastError: string | null
  stale: boolean
}

/** Stand aller Jobs; „stale“, wenn seit dem letzten Erfolg (bzw. dem Start) mehr als die erlaubte Zeit verging. */
export function jobHealth(now = new Date()): JobHealth[] {
  return Object.entries(JOB_LIMITS_MS).map(([name, limit]) => {
    const beat = beats.get(name)
    const since = beat?.lastOk ?? startedAt
    return {
      name,
      lastOk: beat?.lastOk?.toISOString() ?? null,
      lastError: beat?.lastError ?? null,
      stale: now.getTime() - since.getTime() > limit,
    }
  })
}

export function uptimeSeconds(now = new Date()): number {
  return Math.round((now.getTime() - startedAt.getTime()) / 1000)
}
