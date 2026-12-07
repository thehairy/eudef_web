/**
 * Steam-Serverabfrage (A2S) per UDP, wie sie Arma 3 auf dem Abfrage-Port (Spielport + 1) beantwortet:
 * A2S_INFO (Name, Karte, Mission, Spieler, Version, Passwort) und optional A2S_PLAYER (Namen der Spieler).
 * Beide Anfragen gehen mit Challenge: Der Server antwortet zuerst mit 0x41 und einer Nummer, die man mitschickt.
 * Lange Antworten kommen in mehreren Paketen (Kopf 0xFFFFFFFE), die hier zusammengesetzt werden.
 */
import { createSocket, type Socket } from 'node:dgram'

export interface A2sInfo {
  name: string
  map: string
  folder: string
  /** Bei Arma 3: Name der geladenen Mission bzw. Spielmodus */
  game: string
  players: number
  maxPlayers: number
  bots: number
  password: boolean
  version: string
  keywords: string
}

export interface A2sPlayer {
  name: string
  score: number
  /** Sekunden auf dem Server */
  duration: number
}

export interface A2sResult {
  info: A2sInfo
  players: A2sPlayer[] | null
  latencyMs: number
}

const HEADER = Buffer.from([0xFF, 0xFF, 0xFF, 0xFF])
const INFO_PAYLOAD = Buffer.concat([HEADER, Buffer.from('TSource Engine Query\0', 'latin1')])

export class A2sError extends Error {}

/** Lesezeiger über einen Puffer; wirft bei zu kurzen Antworten */
class Reader {
  constructor(private buf: Buffer, public pos = 0) {}
  byte() {
    if (this.pos >= this.buf.length) throw new A2sError('Antwort zu kurz.')
    return this.buf[this.pos++]!
  }

  short() {
    const v = this.buf.readUInt16LE(this.pos)
    this.pos += 2
    return v
  }

  long() {
    const v = this.buf.readInt32LE(this.pos)
    this.pos += 4
    return v
  }

  float() {
    const v = this.buf.readFloatLE(this.pos)
    this.pos += 4
    return v
  }

  str() {
    const end = this.buf.indexOf(0, this.pos)
    if (end < 0) throw new A2sError('Antwort zu kurz.')
    const v = this.buf.toString('utf8', this.pos, end)
    this.pos = end + 1
    return v
  }

  skip(n: number) {
    this.pos += n
  }

  get left() {
    return this.buf.length - this.pos
  }
}

/** Antwort auf A2S_INFO (ohne die vier 0xFF), beginnend mit 0x49 */
export function parseInfo(buf: Buffer): A2sInfo {
  const r = new Reader(buf)
  if (r.byte() !== 0x49) throw new A2sError('Keine Info-Antwort.')
  r.byte() // Protokoll
  const name = r.str()
  const map = r.str()
  const folder = r.str()
  const game = r.str()
  r.short() // App-ID
  const players = r.byte()
  const maxPlayers = r.byte()
  const bots = r.byte()
  r.byte() // Servertyp
  r.byte() // Betriebssystem
  const password = r.byte() === 1
  r.byte() // VAC
  const version = r.left > 0 ? r.str() : ''
  let keywords = ''
  if (r.left > 0) {
    const edf = r.byte()
    if (edf & 0x80) r.skip(2)
    if (edf & 0x10) r.skip(8)
    if (edf & 0x40) {
      r.skip(2)
      r.str()
    }
    if (edf & 0x20) keywords = r.str()
  }
  return { name, map, folder, game, players, maxPlayers, bots, password, version, keywords }
}

/** Antwort auf A2S_PLAYER (ohne die vier 0xFF), beginnend mit 0x44 */
export function parsePlayers(buf: Buffer): A2sPlayer[] {
  const r = new Reader(buf)
  if (r.byte() !== 0x44) throw new A2sError('Keine Spieler-Antwort.')
  const count = r.byte()
  const out: A2sPlayer[] = []
  for (let i = 0; i < count && r.left > 0; i++) {
    r.byte() // Index
    const name = r.str()
    const score = r.long()
    const duration = r.float()
    out.push({ name, score, duration: Math.max(0, Math.round(duration)) })
  }
  return out
}

/** Sammelt die Pakete einer Antwort; liefert die Nutzdaten ohne die vier 0xFF, sobald sie vollständig ist */
class Assembler {
  private parts = new Map<number, Map<number, Buffer>>()
  push(msg: Buffer): Buffer | null {
    if (msg.length < 5) return null
    const head = msg.readInt32LE(0)
    if (head === -1) return msg.subarray(4)
    if (head !== -2) return null
    // Source-Format: ID (4), Gesamtzahl (1), Nummer (1), Paketgröße (2), dann Daten
    const id = msg.readInt32LE(4)
    const total = msg[8]!
    const number = msg[9]!
    const data = msg.subarray(12)
    if ((id >>> 31) === 1) throw new A2sError('Komprimierte Antworten werden nicht unterstützt.')
    const set = this.parts.get(id) ?? new Map<number, Buffer>()
    set.set(number, data)
    this.parts.set(id, set)
    if (set.size < total) return null
    this.parts.delete(id)
    const whole = Buffer.concat([...Array(total).keys()].map(i => set.get(i) ?? Buffer.alloc(0)))
    return whole.readInt32LE(0) === -1 ? whole.subarray(4) : whole
  }
}

/** Eine Anfrage mit Challenge: schickt `build(challenge)`, beantwortet 0x41 mit erneuter Anfrage, bis `want` kommt */
function exchange(sock: Socket, host: string, port: number, build: (challenge: Buffer | null) => Buffer, want: number, timeoutMs: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const asm = new Assembler()
    let rounds = 0
    const timer = setTimeout(() => done(new A2sError('Keine Antwort vom Gameserver.')), timeoutMs)
    const onMessage = (msg: Buffer) => {
      try {
        const body = asm.push(msg)
        if (!body) return
        if (body[0] === 0x41 && body.length >= 5) {
          if (++rounds > 3) return done(new A2sError('Gameserver verlangt immer neue Challenges.'))
          sock.send(build(body.subarray(1, 5)), port, host)
          return
        }
        if (body[0] === want) done(null, body)
      }
      catch (e) {
        done(e instanceof Error ? e : new A2sError(String(e)))
      }
    }
    const onError = (e: Error) => done(e)
    function done(err: Error | null, body?: Buffer) {
      clearTimeout(timer)
      sock.off('message', onMessage)
      sock.off('error', onError)
      if (err) reject(err)
      else resolve(body!)
    }
    sock.on('message', onMessage)
    sock.on('error', onError)
    sock.send(build(null), port, host, (e) => {
      if (e) done(e)
    })
  })
}

/** Fragt Info und auf Wunsch die Spielerliste ab. Wirft, wenn der Server nicht antwortet. */
export async function queryA2s(host: string, port: number, opts: { timeoutMs?: number, players?: boolean } = {}): Promise<A2sResult> {
  const timeoutMs = opts.timeoutMs ?? 3000
  const sock = createSocket(host.includes(':') ? 'udp6' : 'udp4')
  try {
    const started = Date.now()
    const infoBody = await exchange(sock, host, port, ch => (ch ? Buffer.concat([INFO_PAYLOAD, ch]) : INFO_PAYLOAD), 0x49, timeoutMs)
    const latencyMs = Date.now() - started
    const info = parseInfo(infoBody)
    let players: A2sPlayer[] | null = null
    if (opts.players) {
      try {
        const body = await exchange(sock, host, port, ch => Buffer.concat([HEADER, Buffer.from([0x55]), ch ?? Buffer.from([0xFF, 0xFF, 0xFF, 0xFF])]), 0x44, timeoutMs)
        players = parsePlayers(body)
      }
      catch {
        // Spielerliste ist Zugabe; Info reicht für den Status
        players = null
      }
    }
    return { info, players, latencyMs }
  }
  finally {
    sock.close()
  }
}
