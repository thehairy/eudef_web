/**
 * TeamSpeak-ServerQuery (Raw): Escaping, Antworten zerlegen, Fehler-IDs, Rollen-Abgleich ohne Datenbank.
 * Läuft gegen die Attrappe tests/e2e/support/fake-ts3.ts.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { diffRoles, rolesFor } from '../../server/lib/role-sync.ts'
import { buildCommand, escapeValue, parseRows, TsQuery, TsQueryError, unescapeValue } from '../../server/lib/teamspeak/query.ts'
import { channelTree, expandChannels, openSession, sortTsGroups } from '../../server/lib/teamspeak/session.ts'
import { defaultState, type FakeTs3, startFakeTs3 } from '../e2e/support/fake-ts3.ts'

describe('ServerQuery-Protokoll', () => {
  it('escaped und entschlüsselt Sonderzeichen', () => {
    const raw = 'a b|c/d\\e\nf'
    expect(escapeValue(raw)).toBe('a\\sb\\pc\\/d\\\\e\\nf')
    expect(unescapeValue(escapeValue(raw))).toBe(raw)
    expect(buildCommand('sendtextmessage', { targetmode: 1, msg: 'Code 123 456' })).toBe('sendtextmessage targetmode=1 msg=Code\\s123\\s456')
    expect(buildCommand('clientlist', {}, ['uid', '-groups'])).toBe('clientlist -uid -groups')
  })

  it('zerlegt Einträge und Felder', () => {
    expect(parseRows('clid=1 client_nickname=A\\sB|clid=2 client_nickname=C flag')).toEqual([
      { clid: '1', client_nickname: 'A B' },
      { clid: '2', client_nickname: 'C', flag: '' },
    ])
    expect(parseRows('')).toEqual([])
  })
})

describe('ServerQuery gegen die Attrappe', () => {
  let fake: FakeTs3
  const cfg = () => ({ enabled: true, host: '127.0.0.1', queryPort: fake.port, serverPort: 9987, queryUser: 'portal', queryPassword: 'geheim', nickname: 'Portal', ingameChannelIds: [], includeSubchannels: true })

  beforeAll(async () => {
    const state = defaultState()
    state.clients = [{ clid: 5, cldbid: 50, uid: 'u-a=', nickname: 'Anton Test', cid: 3 }]
    fake = await startFakeTs3(state)
  })
  afterAll(() => fake.close())

  it('meldet sich an, liest Clients (ohne Query-Clients), Gruppen und Channels', async () => {
    const s = await openSession(cfg())
    try {
      const clients = await s.clients()
      expect(clients).toEqual([expect.objectContaining({ clid: 5, cldbid: 50, uid: 'u-a=', nickname: 'Anton Test', cid: 3, groups: ['8'] })])
      // TeamSpeak-Reihenfolge: sortid, bei Gleichstand Gruppen-ID; Query-Gruppen fehlen
      expect((await s.groups()).map(g => g.name)).toEqual(['Server Admin', 'Jäger', 'Gefreiter', 'Mitglied', 'Guest'])
      expect(await s.groupsOf(50)).toEqual([])
      await s.addGroup('11', 50)
      await s.addGroup('11', 50) // doppelt: kein Fehler
      expect(await s.groupsOf(50)).toEqual(['11'])
      await s.removeGroup('11', 50)
      await s.removeGroup('11', 50) // schon draußen: kein Fehler
      await s.sendText(5, 'Hallo Welt')
      expect(fake.state.messages.at(-1)).toEqual({ clid: 5, text: 'Hallo Welt' })
      expect(await s.serverName()).toBe('Test-Server')
    }
    finally {
      s.close()
    }
  })

  it('falsches Passwort und falscher Port geben verständliche Fehler', async () => {
    await expect(openSession({ ...cfg(), queryPassword: 'falsch' })).rejects.toThrow(TsQueryError)
    await expect(openSession({ ...cfg(), serverPort: 1234 })).rejects.toThrow(/server is not running/)
    await expect(TsQuery.connect({ host: '127.0.0.1', port: 1, timeoutMs: 2000 })).rejects.toThrow(/Keine Verbindung/)
  })
})

describe('Channels und Rollen', () => {
  const channels = [
    { id: 1, parentId: 0, name: 'Lobby', order: 0 },
    { id: 2, parentId: 0, name: 'Einsatz', order: 1 },
    { id: 3, parentId: 2, name: 'Alpha', order: 0 },
    { id: 6, parentId: 3, name: 'Alpha-1', order: 0 },
    { id: 4, parentId: 2, name: 'Bravo', order: 3 },
  ]
  it('In-Game-Channels mit und ohne Unterchannels', () => {
    expect([...expandChannels([2], channels, true)].sort()).toEqual([2, 3, 4, 6])
    expect([...expandChannels([2], channels, false)]).toEqual([2])
  })
  it('Baum in TS-Reihenfolge mit Tiefe', () => {
    expect(channelTree(channels).map(c => `${'-'.repeat(c.depth)}${c.name}`)).toEqual(['Lobby', 'Einsatz', '-Alpha', '--Alpha-1', '-Bravo'])
  })
  it('Soll-Rollen aus Rang, Laufbahn, Posten, OE und „alle Mitglieder“', () => {
    const maps = [
      { id: 1, externalId: '11', rankId: 7, careerId: null, postId: null, orgUnitId: null, isMemberRole: false },
      { id: 2, externalId: '10', rankId: null, careerId: null, postId: null, orgUnitId: null, isMemberRole: true },
      { id: 3, externalId: '20', rankId: null, careerId: null, postId: 4, orgUnitId: null, isMemberRole: false },
      { id: 4, externalId: '30', rankId: null, careerId: null, postId: null, orgUnitId: 9, isMemberRole: false },
    ]
    expect([...rolesFor({ id: 1, rankId: 7, careerId: 1, orgUnitId: 2, postIds: [4] }, maps)].sort()).toEqual(['10', '11', '20'])
  })
  it('Diff fasst nur verwaltete und früher gesetzte Gruppen an', () => {
    // 6 = Admin (nicht verwaltet), 12 = früher gesetzt, Zuordnung inzwischen gelöscht
    expect(diffRoles(['6', '11', '12'], new Set(['10']), new Set(['10', '11']), ['12'])).toEqual({ add: ['10'], remove: ['11', '12'] })
  })
})

describe('sortTsGroups', () => {
  it('sortiert wie der TeamSpeak-Client: sortid aufsteigend, dann Gruppen-ID numerisch', () => {
    const groups = [
      { id: '20', name: 'B', sortId: 5 },
      { id: '9', name: 'A', sortId: 5 },
      { id: '100', name: 'C', sortId: 0 },
    ]
    expect(sortTsGroups(groups).map(g => g.id)).toEqual(['100', '9', '20'])
  })
})
