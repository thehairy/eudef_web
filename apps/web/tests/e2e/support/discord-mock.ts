/**
 * Discord-Attrappe für die Browser-Tests (OAuth2-Autorisierung, Token, Benutzer, Server-Mitgliedschaft) und ein paar
 * Bot-Endpunkte für 06.8 Discord (Bot, Server, Rollen, Channels; Bot-Token beliebig).
 * Wen die Attrappe anmeldet, steht im Cookie `discord_mock` des Testbrowsers (Discord-ID oder „deny“).
 * Unter /github zusätzlich eine GitHub-Attrappe für 07.1 (Commits und Vergleich mit dem ausgerollten Zweig).
 * Start: node tests/e2e/support/discord-mock.ts
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { GUILD_ID, MEMBER_ROLE_ID, MOCK_PORT, personOfDiscordId } from './fixtures.ts'

function cookie(req: IncomingMessage, name: string): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return decodeURIComponent(v.join('='))
  }
  return null
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

async function readBody(req: IncomingMessage): Promise<URLSearchParams> {
  let raw = ''
  for await (const chunk of req) raw += chunk
  return new URLSearchParams(raw)
}

function userFromToken(req: IncomingMessage) {
  const token = /^Bearer tok-(\d+)$/.exec(req.headers.authorization ?? '')?.[1]
  return token ? personOfDiscordId(token) && { id: token, ...personOfDiscordId(token)! } : null
}

function memberBody(id: string) {
  const found = personOfDiscordId(id)
  if (!found || !found.person.onServer) return null
  return { roles: found.person.memberRole ? [MEMBER_ROLE_ID, '900000000000000951'] : ['900000000000000951'] }
}

/* Erfundene Commits für 07.1; c2 und c3 fehlen dem ausgerollten Zweig per SHA, c2 ist aber per Squash übernommen */
const GH_COMMITS = [
  ['c3'.padEnd(40, '3'), 'Testseite: neue Kachel (#3)\n\nKachel zeigt jetzt die Anzahl.\n\nCo-authored-by: Probe <probe@example.test>', '2026-12-06T15:00:00Z'],
  ['c2'.padEnd(40, '2'), 'Musterliste sortierbar (#2)', '2026-12-05T12:30:00Z'],
  ['c1'.padEnd(40, '1'), 'Erster Stand', '2026-12-04T09:00:00Z'],
].map(([sha, message, date]) => ({
  sha,
  html_url: `https://github.com/muster/portal/commit/${sha}`,
  commit: { message, author: { name: 'Muster', date }, committer: { date } },
  author: { login: 'muster' },
}))

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${MOCK_PORT}`)

  if (req.method === 'GET' && url.pathname === '/oauth2/authorize') {
    const back = new URL(url.searchParams.get('redirect_uri') ?? 'http://127.0.0.1:3000/auth/discord/callback')
    back.searchParams.set('state', url.searchParams.get('state') ?? '')
    const who = cookie(req, 'discord_mock')
    if (!who || who === 'deny') back.searchParams.set('error', 'access_denied')
    else back.searchParams.set('code', `code-${who}`)
    res.writeHead(302, { Location: back.toString() })
    res.end()
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/oauth2/token') {
    const body = await readBody(req)
    const id = /^code-(\d+)$/.exec(body.get('code') ?? '')?.[1]
    if (!id || !personOfDiscordId(id)) return json(res, 400, { error: 'invalid_grant' })
    return json(res, 200, { access_token: `tok-${id}`, token_type: 'Bearer', scope: 'identify guilds.members.read', expires_in: 600 })
  }

  if (req.method === 'POST' && url.pathname === '/api/oauth2/token/revoke') return json(res, 200, {})

  // Bot-Endpunkte (06.8 Discord: Verbindung testen)
  if (/^Bot \S+$/.test(req.headers.authorization ?? '')) {
    if (req.method === 'GET' && url.pathname === '/api/users/@me') return json(res, 200, { id: '900000000000000990', username: 'EUDEF-Bot' })
    if (req.method === 'GET' && url.pathname === `/api/guilds/${GUILD_ID}`) return json(res, 200, { id: GUILD_ID, name: 'EUDEF Testserver' })
    if (req.method === 'GET' && url.pathname === `/api/guilds/${GUILD_ID}/roles`) {
      return json(res, 200, [
        { id: GUILD_ID, name: '@everyone', position: 0, managed: false, color: 0 },
        { id: MEMBER_ROLE_ID, name: 'Mitglied', position: 1, managed: false, color: 0x8DB8E8 },
        { id: '900000000000000961', name: 'Gefreiter', position: 2, managed: false, color: 0 },
        { id: '900000000000000962', name: '1. OE', position: 3, managed: false, color: 0xE0A43A },
        { id: '900000000000000969', name: 'EUDEF-Bot', position: 9, managed: true, color: 0 },
      ])
    }
    if (req.method === 'GET' && url.pathname === `/api/guilds/${GUILD_ID}/channels`) {
      return json(res, 200, [
        { id: '900000000000000971', name: 'Missionen', type: 4, parent_id: null, position: 1 },
        { id: '900000000000000972', name: 'Events', type: 4, parent_id: null, position: 2 },
        { id: '900000000000000973', name: 'changelog', type: 0, parent_id: null, position: 3 },
        { id: '900000000000000974', name: 'personalankündigung', type: 0, parent_id: null, position: 4 },
      ])
    }
    if (req.method === 'GET' && url.pathname === `/api/guilds/${GUILD_ID}/members`) return json(res, 200, [])
  }

  if (req.method === 'GET' && url.pathname === '/api/users/@me') {
    const u = userFromToken(req)
    if (!u) return json(res, 401, { message: '401: Unauthorized' })
    return json(res, 200, { id: u.id, username: u.person.name.toLowerCase(), global_name: u.person.name, avatar: null })
  }

  if (req.method === 'GET' && url.pathname === `/api/users/@me/guilds/${GUILD_ID}/member`) {
    const u = userFromToken(req)
    if (!u) return json(res, 401, { message: '401: Unauthorized' })
    const body = memberBody(u.id)
    return body ? json(res, 200, body) : json(res, 404, { message: 'Unknown Guild', code: 10004 })
  }

  if (req.method === 'GET' && url.pathname === '/github/repos/muster/portal/commits') {
    // Der ausgerollte Zweig hat c2 per Squash übernommen, c3 fehlt noch
    if (url.searchParams.get('sha') === 'netcup') return json(res, 200, [{ ...GH_COMMITS[1]!, sha: 'd2'.padEnd(40, '2'), commit: { ...GH_COMMITS[1]!.commit, message: 'Musterliste sortierbar (#2) (#4)' } }])
    return json(res, 200, url.searchParams.get('page') === '1' ? GH_COMMITS : [])
  }
  if (req.method === 'GET' && url.pathname === '/github/repos/muster/portal/compare/netcup...main') {
    return json(res, 200, { commits: GH_COMMITS.slice(0, 2) })
  }

  if (req.method === 'GET' && url.pathname === '/health') return json(res, 200, { ok: true })
  json(res, 404, { message: 'Not Found' })
})

server.listen(MOCK_PORT, '127.0.0.1', () => console.log(`Discord-Attrappe auf http://127.0.0.1:${MOCK_PORT}`))
