import { describe, expect, it } from 'vitest'
import { armaConnectUrl, gameserverIdOf, gameserverKey, gameserverOpen, gameserverQueryPort, isGameserverKey, missionGameserver, statusKeyRank } from '../src/index.ts'

describe('Gameserver', () => {
  it('Status-Schlüssel gs:<id>', () => {
    expect(gameserverKey(7)).toBe('gs:7')
    expect(gameserverIdOf('gs:7')).toBe(7)
    expect(gameserverIdOf('gs:x')).toBeNull()
    expect(gameserverIdOf('teamspeak')).toBeNull()
    expect(isGameserverKey('gs:12')).toBe(true)
    expect(['portal', 'gs:2', 'skilltree', 'teamspeak'].sort((a, b) => statusKeyRank(a) - statusKeyRank(b))).toEqual(['teamspeak', 'gs:2', 'skilltree', 'portal'])
  })

  it('Abfrage-Port: eigener Eintrag, sonst Spielport + 1', () => {
    expect(gameserverQueryPort({ gamePort: 2302, queryPort: null })).toBe(2303)
    expect(gameserverQueryPort({ gamePort: 2402, queryPort: 2500 })).toBe(2500)
  })

  it('Verbinden-Link startet Arma 3 mit Server, Port und Passwort', () => {
    expect(armaConnectUrl({ host: '203.0.113.5', gamePort: 2302, password: 'geheim 1' }))
      .toBe('steam://run/107410//-connect%3D203.0.113.5%20-port%3D2302%20-password%3Dgeheim%201')
    expect(armaConnectUrl({ host: 'arma.example.net', gamePort: 2402, password: '' })).toBe('steam://run/107410//-connect%3Darma.example.net%20-port%3D2402')
  })

  it('offen ab einer Stunde vor Beginn bis zum Abschluss', () => {
    const startsAt = new Date('2026-12-10T19:00:00Z')
    const endsAt = new Date('2026-12-10T22:00:00Z')
    const m = { status: 'published', startsAt, endsAt, closedAt: null as Date | null }
    expect(gameserverOpen(m, new Date('2026-12-10T17:59:00Z'))).toBe(false)
    expect(gameserverOpen(m, new Date('2026-12-10T18:00:00Z'))).toBe(true)
    // Überzogen, aber nicht abgeschlossen: weiter offen
    expect(gameserverOpen(m, new Date('2026-12-10T23:30:00Z'))).toBe(true)
    expect(gameserverOpen({ ...m, closedAt: new Date('2026-12-10T22:10:00Z') }, new Date('2026-12-10T22:15:00Z'))).toBe(false)
    expect(gameserverOpen({ ...m, status: 'ended' }, new Date('2026-12-10T20:00:00Z'))).toBe(false)
    expect(gameserverOpen({ ...m, status: 'pending_approval' }, new Date('2026-12-10T20:00:00Z'))).toBe(false)
  })

  it('Server der Mission: eigene Wahl, sonst Standard', () => {
    const list = [
      { id: 1, isDefault: false, disabled: false },
      { id: 2, isDefault: true, disabled: false },
      { id: 3, isDefault: false, disabled: true },
    ]
    expect(missionGameserver(list, 1)?.id).toBe(1)
    expect(missionGameserver(list, null)?.id).toBe(2)
    expect(missionGameserver(list, 99)?.id).toBe(2)
    // Ausgeblendet, aber ausdrücklich gewählt: bleibt
    expect(missionGameserver(list, 3)?.id).toBe(3)
    expect(missionGameserver([], null)).toBeNull()
  })
})
