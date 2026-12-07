/**
 * Attrappe eines Arma-3-Servers für A2S (UDP): verlangt eine Challenge, antwortet auf Info und Spielerliste.
 * Mit `split` kommt die Spielerliste in mehreren Paketen. Auch eigenständig startbar (Screenshots):
 *   node tests/e2e/support/fake-a2s.ts 2303
 */
import { createSocket } from 'node:dgram'

export interface FakeA2sOptions {
  port?: number
  name?: string
  map?: string
  mission?: string
  players?: { name: string, duration: number }[]
  maxPlayers?: number
  split?: boolean
}

const cstr = (s: string) => Buffer.from(`${s}\0`, 'utf8')

export function infoPacket(o: FakeA2sOptions) {
  const players = o.players ?? []
  return Buffer.concat([
    Buffer.from([0xFF, 0xFF, 0xFF, 0xFF, 0x49, 17]),
    cstr(o.name ?? 'Probe-Server'), cstr(o.map ?? 'Altis'), cstr('Arma3'), cstr(o.mission ?? 'Probe-Mission'),
    Buffer.from([0x0A, 0x01]), // App-ID 266 (beliebig)
    Buffer.from([players.length, o.maxPlayers ?? 64, 0, 0x64, 0x6C, 0, 0]),
    cstr('2.20.152984'),
    Buffer.from([0x20]), cstr('bf,r220,n0,s1'),
  ])
}

export function playersPacket(o: FakeA2sOptions) {
  const players = o.players ?? []
  const parts: Buffer[] = [Buffer.from([0xFF, 0xFF, 0xFF, 0xFF, 0x44, players.length])]
  players.forEach((p, i) => {
    const tail = Buffer.alloc(8)
    tail.writeInt32LE(0, 0)
    tail.writeFloatLE(p.duration, 4)
    parts.push(Buffer.from([i]), cstr(p.name), tail)
  })
  return Buffer.concat(parts)
}

/** Teilt eine Antwort in Source-Splitpakete (Kopf 0xFFFFFFFE) */
export function splitPackets(whole: Buffer, size = 40) {
  const chunks: Buffer[] = []
  for (let i = 0; i < whole.length; i += size) chunks.push(whole.subarray(i, i + size))
  return chunks.map((c, n) => {
    const head = Buffer.alloc(12)
    head.writeInt32LE(-2, 0)
    head.writeInt32LE(1234, 4)
    head[8] = chunks.length
    head[9] = n
    head.writeUInt16LE(1248, 10)
    return Buffer.concat([head, c])
  })
}

export async function startFakeA2s(opts: FakeA2sOptions = {}) {
  const sock = createSocket('udp4')
  const challenge = Buffer.from([0x11, 0x22, 0x33, 0x44])
  const seen: string[] = []
  sock.on('message', (msg, rinfo) => {
    const reply = (b: Buffer) => sock.send(b, rinfo.port, rinfo.address)
    const kind = msg[4]
    seen.push(kind === 0x54 ? 'info' : kind === 0x55 ? 'players' : 'other')
    const tail = msg.subarray(msg.length - 4)
    const ok = tail.equals(challenge)
    if (!ok) return reply(Buffer.concat([Buffer.from([0xFF, 0xFF, 0xFF, 0xFF, 0x41]), challenge]))
    if (kind === 0x54) return reply(infoPacket(opts))
    if (kind === 0x55) {
      const whole = playersPacket(opts)
      if (opts.split) for (const p of splitPackets(whole).reverse()) reply(p)
      else reply(whole)
    }
  })
  await new Promise<void>(resolve => sock.bind(opts.port ?? 0, '127.0.0.1', resolve))
  return {
    port: sock.address().port,
    seen,
    close: () => new Promise<void>(resolve => sock.close(() => resolve())),
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.argv[2] ?? 2303)
  const s = await startFakeA2s({ port, players: [{ name: 'Syn-Muster', duration: 3600 }, { name: 'Gast-Probe', duration: 120 }] })
  console.log(`Fake-A2S auf 127.0.0.1:${s.port}`)
}
