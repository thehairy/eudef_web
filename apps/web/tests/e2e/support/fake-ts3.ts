/**
 * Attrappe einer TeamSpeak-3-ServerQuery (Raw, wie Port 10011) für Tests und Screenshots.
 * Kennt nur die Befehle, die das Portal benutzt. Alle Namen sind erfunden.
 *
 * Eigenständig starten (z. B. für Screenshots): node apps/web/tests/support/fake-ts3.ts [port]
 */
import { createServer, type Server, type Socket } from 'node:net'

export interface FakeClient {
  clid: number
  cldbid: number
  uid: string
  nickname: string
  cid: number
  away?: boolean
}

export interface FakeTs3State {
  user: string
  password: string
  serverPort: number
  serverName: string
  channels: { cid: number, pid: number, name: string, order: number }[]
  groups: { sgid: string, name: string, type?: number, sortid?: number }[]
  clients: FakeClient[]
  /** cldbid → Servergruppen */
  membership: Map<number, Set<string>>
  /** Datenbank: uid → cldbid (auch Offline-Clients) */
  known: Map<string, number>
  /** Gesendete Privatnachrichten */
  messages: { clid: number, text: string }[]
  /** Alle empfangenen Befehle (Name) */
  log: string[]
  /** Fehler für einen Befehl erzwingen, z. B. { servergroupaddclient: [2568, 'insufficient client permissions'] } */
  failOn: Record<string, [number, string]>
}

const esc = (v: string) => v.replace(/\\/g, '\\\\').replace(/\//g, '\\/').replace(/ /g, '\\s').replace(/\|/g, '\\p').replace(/\n/g, '\\n')
const unesc = (v: string) => v.replace(/\\(.)/g, (_m, c: string) => ({ 's': ' ', 'p': '|', '/': '/', '\\': '\\', 'n': '\n', 'r': '\r', 't': '\t' } as Record<string, string>)[c] ?? c)
const row = (o: Record<string, string | number>) => Object.entries(o).map(([k, v]) => `${k}=${esc(String(v))}`).join(' ')

export function defaultState(): FakeTs3State {
  const state: FakeTs3State = {
    user: 'portal',
    password: 'geheim',
    serverPort: 9987,
    serverName: 'Test-Server',
    channels: [
      { cid: 1, pid: 0, name: 'Lobby', order: 0 },
      { cid: 2, pid: 0, name: 'Einsatz', order: 1 },
      { cid: 3, pid: 2, name: 'Alpha', order: 0 },
      { cid: 4, pid: 2, name: 'Bravo', order: 3 },
      { cid: 5, pid: 0, name: 'AFK', order: 2 },
    ],
    groups: [
      // sortid absichtlich gegen ID- und Namensreihenfolge (wie im TS-Client sortiert)
      { sgid: '6', name: 'Server Admin', sortid: 1 },
      { sgid: '8', name: 'Guest', sortid: 90 },
      { sgid: '10', name: 'Mitglied', sortid: 30 },
      { sgid: '11', name: 'Jäger', sortid: 20 },
      { sgid: '12', name: 'Gefreiter', sortid: 20 },
      { sgid: '2', name: 'Admin Server Query', type: 2 },
    ],
    clients: [],
    membership: new Map(),
    known: new Map(),
    messages: [],
    log: [],
    failOn: {},
  }
  return state
}

export interface FakeTs3 {
  port: number
  state: FakeTs3State
  close: () => Promise<void>
}

export async function startFakeTs3(state: FakeTs3State = defaultState(), port = 0): Promise<FakeTs3> {
  const sockets = new Set<Socket>()
  const server: Server = createServer((socket) => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
    socket.setEncoding('utf8')
    socket.write('TS3\n\rWelcome to the TeamSpeak 3 ServerQuery interface (Attrappe).\n\r')
    let loggedIn = false
    let selected = false
    let buf = ''
    const ok = (data?: string) => socket.write(`${data ? `${data}\n\r` : ''}error id=0 msg=ok\n\r`)
    const err = (id: number, msg: string) => socket.write(`error id=${id} msg=${esc(msg)}\n\r`)
    socket.on('data', (chunk: string) => {
      buf += chunk
      let i: number
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim()
        buf = buf.slice(i + 1)
        if (!line) continue
        const [cmd, ...parts] = line.split(' ')
        const p: Record<string, string> = {}
        const flags = new Set<string>()
        for (const part of parts) {
          if (part.startsWith('-')) flags.add(part.slice(1))
          else {
            const j = part.indexOf('=')
            p[part.slice(0, j)] = unesc(part.slice(j + 1))
          }
        }
        state.log.push(cmd!)
        const forced = state.failOn[cmd!]
        if (forced) {
          err(...forced)
          continue
        }
        if (cmd === 'quit') {
          ok()
          socket.end()
          continue
        }
        if (cmd === 'login') {
          if (p.client_login_name === state.user && p.client_login_password === state.password) {
            loggedIn = true
            ok()
          }
          else err(520, 'invalid loginname or password')
          continue
        }
        if (!loggedIn) {
          err(518, 'not logged in')
          continue
        }
        if (cmd === 'use') {
          if (Number(p.port) === state.serverPort) {
            selected = true
            ok()
          }
          else err(1033, 'server is not running')
          continue
        }
        if (!selected) {
          err(1024, 'invalid serverID')
          continue
        }
        switch (cmd) {
          case 'clientupdate':
            ok()
            break
          case 'serverinfo':
            ok(row({ virtualserver_name: state.serverName, virtualserver_port: state.serverPort, virtualserver_clientsonline: state.clients.length + 1, virtualserver_queryclientsonline: 1, virtualserver_maxclients: 64, virtualserver_uptime: 3600 * 50, virtualserver_version: '3.13.7 [Build: 1655727713]' }))
            break
          case 'clientlist': {
            const rows = [
              row({ clid: 999, cid: 1, client_database_id: 1, client_nickname: 'serveradmin', client_type: 1, client_unique_identifier: 'serveradmin', client_servergroups: '2', client_away: 0, client_input_muted: 0, client_output_muted: 0 }),
              ...state.clients.map(c => row({
                clid: c.clid, cid: c.cid, client_database_id: c.cldbid, client_nickname: c.nickname, client_type: 0,
                client_unique_identifier: c.uid, client_servergroups: [...(state.membership.get(c.cldbid) ?? new Set(['8']))].join(','),
                client_away: c.away ? 1 : 0, client_input_muted: 0, client_output_muted: 0,
              })),
            ]
            ok(rows.join('|'))
            break
          }
          case 'channellist':
            ok(state.channels.map(c => row({ cid: c.cid, pid: c.pid, channel_order: c.order, channel_name: c.name, total_clients: 0 })).join('|'))
            break
          case 'servergrouplist':
            ok(state.groups.map(g => row({ sgid: g.sgid, name: g.name, type: g.type ?? 1, sortid: g.sortid ?? 0 })).join('|'))
            break
          case 'servergroupsbyclientid': {
            const set = state.membership.get(Number(p.cldbid))
            if (!set?.size) err(1281, 'database empty result set')
            else ok([...set].map(sgid => row({ name: state.groups.find(g => g.sgid === sgid)?.name ?? '', sgid, cldbid: p.cldbid! })).join('|'))
            break
          }
          case 'servergroupaddclient': {
            const set = state.membership.get(Number(p.cldbid)) ?? new Set<string>()
            if (set.has(p.sgid!)) {
              err(2561, 'duplicate entry')
              break
            }
            set.add(p.sgid!)
            state.membership.set(Number(p.cldbid), set)
            ok()
            break
          }
          case 'servergroupdelclient': {
            const set = state.membership.get(Number(p.cldbid))
            if (!set?.delete(p.sgid!)) err(2563, 'empty result set')
            else ok()
            break
          }
          case 'sendtextmessage':
            if (!state.clients.some(c => c.clid === Number(p.target))) err(512, 'invalid clientID')
            else {
              state.messages.push({ clid: Number(p.target), text: p.msg ?? '' })
              ok()
            }
            break
          default:
            err(256, 'command not found')
        }
      }
    })
  })
  await new Promise<void>(resolve => server.listen(port, '127.0.0.1', resolve))
  const address = server.address()
  return {
    port: typeof address === 'object' && address ? address.port : port,
    state,
    close: () => new Promise((resolve) => {
      for (const s of sockets) s.destroy()
      server.close(() => resolve())
    }),
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop()!)) {
  const state = defaultState()
  state.clients = [
    { clid: 21, cldbid: 101, uid: 'uid-muster=', nickname: 'Muster', cid: 3 },
    { clid: 22, cldbid: 102, uid: 'uid-probe=', nickname: 'Probe', cid: 4 },
    { clid: 23, cldbid: 103, uid: 'uid-beispiel=', nickname: 'Beispiel', cid: 1 },
    { clid: 24, cldbid: 104, uid: 'uid-gast=', nickname: 'Gast 1', cid: 5, away: true },
  ]
  const fake = await startFakeTs3(state, Number(process.argv[2] ?? 10011))
  console.log(`Attrappe der TS3-ServerQuery auf 127.0.0.1:${fake.port} (Benutzer portal / geheim, Server-Port 9987)`)
}
