import { afterEach, describe, expect, it, vi } from 'vitest'
import { placementPositions } from '../../server/lib/discord-bot.ts'
import { buildAuthorizeUrl, type DiscordConfig, fetchGuildStatus, fetchUser, parseRoleIds, roleCheckEnabled } from '../../server/lib/discord.ts'

const cfg: DiscordConfig = {
  clientId: 'client',
  clientSecret: 'secret',
  guildId: '900',
  memberRoleIds: ['10', '11'],
  botToken: '',
  apiBase: 'https://discord.test/api',
  authorizeUrl: 'https://discord.test/oauth2/authorize',
}

afterEach(() => vi.unstubAllGlobals())

function stubFetch(status: number, body: unknown) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', fn)
  return fn
}

describe('Discord-OAuth', () => {
  it('fragt nur identify und guilds.members.read ab (DS-01)', () => {
    const url = new URL(buildAuthorizeUrl(cfg, { state: 'abc', redirectUri: 'https://eudef.test/auth/discord/callback' }))
    expect(url.searchParams.get('scope')).toBe('identify guilds.members.read')
    expect(url.searchParams.get('state')).toBe('abc')
    expect(url.searchParams.get('response_type')).toBe('code')
  })

  it('liest Rollen-IDs kommagetrennt', () => {
    expect(parseRoleIds(' 1, 2 ,,3 ')).toEqual(['1', '2', '3'])
    expect(parseRoleIds('')).toEqual([])
    expect(roleCheckEnabled({ guildId: '900', memberRoleIds: [] })).toBe(false)
    expect(roleCheckEnabled({ guildId: '', memberRoleIds: ['1'] })).toBe(false)
    expect(roleCheckEnabled(cfg)).toBe(true)
  })

  it('nimmt den Anzeigenamen, sonst den Benutzernamen', async () => {
    stubFetch(200, { id: '123456789012345678', username: 'muster', global_name: 'Muster', avatar: 'abc', email: 'x@y' })
    expect(await fetchUser(cfg, 't')).toEqual({ id: '123456789012345678', username: 'muster', name: 'Muster' })
    stubFetch(200, { id: '123456789012345678', username: 'muster', global_name: null })
    expect((await fetchUser(cfg, 't')).name).toBe('muster')
  })

  it('Mitglieder-Rolle: eine der konfigurierten Rollen genügt', async () => {
    stubFetch(200, { roles: ['5', '11'] })
    expect(await fetchGuildStatus(cfg, 't')).toEqual({ onServer: true, hasMemberRole: true })
    stubFetch(200, { roles: ['5'] })
    expect(await fetchGuildStatus(cfg, 't')).toEqual({ onServer: true, hasMemberRole: false })
  })

  it('nicht auf dem Server: 404 von Discord', async () => {
    stubFetch(404, { message: 'Unknown Guild', code: 10004 })
    expect(await fetchGuildStatus(cfg, 't')).toEqual({ onServer: false, hasMemberRole: false })
  })

  it('andere Fehler brechen den Login ab', async () => {
    stubFetch(500, {})
    await expect(fetchGuildStatus(cfg, 't')).rejects.toThrow('nicht lesbar')
  })
})

describe('Missions-Channel einsortieren', () => {
  const ch = (id: string, position: number, parent = 'K', type = 0) => ({ id, name: id, type, parent_id: parent, position })
  const channels = [ch('100', 5), ch('101', 6), ch('102', 2, 'X'), ch('103', 7, 'K', 2), ch('199', 9)]

  it('oben: neuer Channel bekommt die kleinste Position, die anderen rücken nach', () => {
    expect(placementPositions(channels, '199', 'K', { mode: 'top' })).toEqual([{ id: '199', position: 5 }, { id: '100', position: 6 }, { id: '101', position: 7 }])
  })

  it('unter einem Channel; unbekannter Anker = oben; unten ändert nichts', () => {
    expect(placementPositions(channels, '199', 'K', { mode: 'below', anchorId: '100' })).toEqual([{ id: '199', position: 6 }, { id: '101', position: 7 }])
    expect(placementPositions(channels, '199', 'K', { mode: 'below', anchorId: '555' })[0]).toEqual({ id: '199', position: 5 })
    expect(placementPositions(channels, '199', 'K', { mode: 'bottom' })).toEqual([{ id: '199', position: 7 }])
  })
})
