/**
 * A2S-Abfrage gegen eine UDP-Attrappe: Challenge, Info, Spielerliste (auch in mehreren Paketen), Zeitüberschreitung.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { A2sError, parseInfo, queryA2s } from '../../server/lib/status/a2s.ts'
import { probeGameserver } from '../../server/lib/status/probes.ts'
import { infoPacket, startFakeA2s } from '../e2e/support/fake-a2s.ts'

const players = [{ name: 'Muster', duration: 3600 }, { name: 'Probe', duration: 125.5 }]
let close: (() => Promise<void>) | null = null
afterEach(async () => {
  await close?.()
  close = null
})

describe('A2S', () => {
  it('liest die Info-Antwort samt Version und Stichworten', () => {
    const info = parseInfo(infoPacket({ name: 'Muster-Server', map: 'Tanoa', players }).subarray(4))
    expect(info).toMatchObject({ name: 'Muster-Server', map: 'Tanoa', game: 'Probe-Mission', players: 2, maxPlayers: 64, password: false, version: '2.20.152984', keywords: 'bf,r220,n0,s1' })
  })

  it('zu kurze Antwort wirft A2sError', () => {
    expect(() => parseInfo(Buffer.from([0x49, 17, 0x41]))).toThrow(A2sError)
  })

  it('fragt mit Challenge Info und Spielerliste ab', async () => {
    const fake = await startFakeA2s({ players })
    close = fake.close
    const res = await queryA2s('127.0.0.1', fake.port, { players: true, timeoutMs: 1000 })
    expect(res.info.players).toBe(2)
    expect(res.players?.map(p => p.name)).toEqual(['Muster', 'Probe'])
    expect(res.players?.[1]?.duration).toBe(126) // gerundet
    expect(fake.seen).toEqual(['info', 'info', 'players', 'players'])
  })

  it('setzt eine Spielerliste aus mehreren Paketen (auch in falscher Reihenfolge) zusammen', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ name: `Probe-${i}`, duration: i * 60 }))
    const fake = await startFakeA2s({ players: many, split: true })
    close = fake.close
    const res = await queryA2s('127.0.0.1', fake.port, { players: true, timeoutMs: 1000 })
    expect(res.players).toHaveLength(12)
    expect(res.players?.[11]?.name).toBe('Probe-11')
  })

  it('Prüfung: erreichbar → ok mit Kennzahlen; ohne Antwort → fail', async () => {
    const fake = await startFakeA2s({ players, mission: 'Probe-Einsatz' })
    close = fake.close
    const ok = await probeGameserver({ host: '127.0.0.1', port: fake.port }, { players: true })
    expect(ok?.outcome).toBe('ok')
    expect(ok?.info).toMatchObject({ players: 2, max: 64, mission: 'Probe-Einsatz', map: 'Altis' })

    const silent = await probeGameserver({ host: '127.0.0.1', port: 9 }, {
      players: false,
      query: () => Promise.reject(new A2sError('Keine Antwort vom Gameserver.')),
    })
    expect(silent?.outcome).toBe('fail')
    expect(silent?.error).toContain('Keine Antwort')
  })

  it('ohne Adresse keine Prüfung', async () => {
    expect(await probeGameserver(null, { players: false })).toBeNull()
  })
})
