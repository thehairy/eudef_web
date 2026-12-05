import { describe, expect, it } from 'vitest'
import { jobHealth, withHeartbeat } from '../../server/utils/heartbeat.ts'

describe('Job-Lebenszeichen für /api/health', () => {
  it('ist direkt nach dem Start nicht überfällig', () => {
    expect(jobHealth().every(j => !j.stale)).toBe(true)
  })

  it('merkt sich Erfolg und Fehler', async () => {
    await withHeartbeat('missions:autoassign', async () => 1)
    const fail = async (): Promise<never> => {
      throw new Error('kaputt')
    }
    await expect(withHeartbeat('sanctions:decay', fail)).rejects.toThrow('kaputt')
    const jobs = Object.fromEntries(jobHealth().map(j => [j.name, j]))
    expect(jobs['missions:autoassign']!.lastOk).not.toBeNull()
    expect(jobs['sanctions:decay']!.lastError).toBe('kaputt')
  })

  it('meldet einen Job als überfällig, wenn sein letzter Erfolg zu lange her ist', () => {
    const later = new Date(Date.now() + 6 * 60_000)
    const jobs = Object.fromEntries(jobHealth(later).map(j => [j.name, j]))
    expect(jobs['missions:autoassign']!.stale).toBe(true)
    expect(jobs['privacy:retention']!.stale).toBe(false)
  })
})
