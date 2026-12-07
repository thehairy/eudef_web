/**
 * Schlanker TeamSpeak-3-ServerQuery-Client (Raw-Protokoll über TCP, Standard-Port 10011), ohne Zusatzbibliothek.
 * Verbindung je Abgleich auf- und wieder abbauen: Auf dem Webhosting gibt es keinen Dauerprozess.
 *
 * Protokoll: Zeilen enden auf "\n\r"; nach dem Verbinden kommen „TS3“ und eine Begrüßung. Jede Antwort endet mit
 * `error id=<n> msg=<text>`; davor stehen optional Datenzeilen (Einträge mit „|“ getrennt, Felder mit Leerzeichen).
 * Ereignisse (`notify…`) abonnieren wir nicht; falls doch welche kommen, werden sie übersprungen.
 *
 * Gegen den Flood-Schutz des Servers (Standard: 10 Befehle in 3 s für nicht freigegebene IPs) wartet der Client
 * zwischen zwei Befehlen mindestens `minIntervalMs` (Standard 350 ms). Die Tests laufen gegen eine Attrappe ohne
 * Flood-Schutz und setzen den Abstand per TS_QUERY_MIN_INTERVAL_MS auf 0.
 */
import { Socket } from 'node:net'

export interface QueryOptions {
  host: string
  port: number
  timeoutMs?: number
  /** Mindestabstand zwischen zwei Befehlen */
  minIntervalMs?: number
}

export type QueryRow = Record<string, string>

export class TsQueryError extends Error {
  constructor(message: string, readonly id: number, readonly command: string) {
    super(message)
  }
}

const ESCAPES: [string, string][] = [
  ['\\', '\\\\'], ['/', '\\/'], [' ', '\\s'], ['|', '\\p'], ['\x07', '\\a'], ['\b', '\\b'], ['\f', '\\f'], ['\n', '\\n'], ['\r', '\\r'], ['\t', '\\t'], ['\v', '\\v'],
]
const UNESCAPE = new Map(ESCAPES.map(([raw, esc]) => [esc[1]!, raw]))

export function escapeValue(value: string): string {
  let out = ''
  for (const ch of value) out += ESCAPES.find(([raw]) => raw === ch)?.[1] ?? ch
  return out
}

export function unescapeValue(value: string): string {
  return value.replace(/\\(.)/g, (m, c: string) => UNESCAPE.get(c) ?? m)
}

/** Datenzeile → Einträge */
export function parseRows(line: string): QueryRow[] {
  if (!line) return []
  return line.split('|').map((entry) => {
    const row: QueryRow = {}
    for (const pair of entry.split(' ')) {
      if (!pair) continue
      const i = pair.indexOf('=')
      if (i < 0) row[pair] = ''
      else row[pair.slice(0, i)] = unescapeValue(pair.slice(i + 1))
    }
    return row
  })
}

export function buildCommand(cmd: string, params: Record<string, string | number | undefined> = {}, flags: string[] = []): string {
  const parts = [cmd]
  for (const [k, v] of Object.entries(params)) if (v !== undefined) parts.push(`${k}=${escapeValue(String(v))}`)
  for (const f of flags) parts.push(f.startsWith('-') ? f : `-${f}`)
  return parts.join(' ')
}

/** Standard-Mindestabstand; nur Tests überschreiben ihn per Umgebungsvariable */
function defaultMinInterval(): number {
  const raw = process.env.TS_QUERY_MIN_INTERVAL_MS
  const v = raw ? Number(raw) : Number.NaN
  return Number.isFinite(v) && v >= 0 ? v : 350
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export class TsQuery {
  private socket: Socket
  private buffer = ''
  private lines: string[] = []
  private waiter: (() => void) | null = null
  private failure: Error | null = null
  private lastSent = 0
  private queue: Promise<unknown> = Promise.resolve()
  readonly timeoutMs: number
  readonly minIntervalMs: number

  private constructor(socket: Socket, opts: QueryOptions) {
    this.socket = socket
    this.timeoutMs = opts.timeoutMs ?? 10_000
    this.minIntervalMs = opts.minIntervalMs ?? defaultMinInterval()
    socket.setEncoding('utf8')
    socket.on('data', (chunk: string) => {
      this.buffer += chunk
      let i: number
      while ((i = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, i).replace(/\r/g, '')
        this.buffer = this.buffer.slice(i + 1)
        if (line.trim() !== '') this.lines.push(line)
      }
      this.wake()
    })
    const fail = (e: Error) => {
      this.failure ??= e
      this.wake()
    }
    socket.on('error', fail)
    socket.on('close', () => fail(new Error('TeamSpeak hat die Verbindung geschlossen.')))
  }

  private wake() {
    const w = this.waiter
    this.waiter = null
    w?.()
  }

  private async nextLine(deadline: number): Promise<string> {
    for (;;) {
      const line = this.lines.shift()
      if (line !== undefined) return line
      if (this.failure) throw this.failure
      const left = deadline - Date.now()
      if (left <= 0) throw new Error('Zeitüberschreitung bei der TeamSpeak-ServerQuery.')
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, left)
        this.waiter = () => {
          clearTimeout(t)
          resolve()
        }
      })
    }
  }

  static async connect(opts: QueryOptions): Promise<TsQuery> {
    const socket = new Socket()
    const timeoutMs = opts.timeoutMs ?? 10_000
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => {
        socket.destroy()
        reject(new Error(`Keine Verbindung zu ${opts.host}:${opts.port} (Zeitüberschreitung).`))
      }, timeoutMs)
      socket.once('error', (e) => {
        clearTimeout(t)
        reject(new Error(`Keine Verbindung zu ${opts.host}:${opts.port}: ${e.message}`))
      })
      socket.connect(opts.port, opts.host, () => {
        clearTimeout(t)
        resolve()
      })
    })
    const q = new TsQuery(socket, opts)
    const deadline = Date.now() + timeoutMs
    const first = await q.nextLine(deadline)
    if (first.trim() !== 'TS3') {
      q.close()
      throw new Error('Gegenstelle ist keine TeamSpeak-3-ServerQuery (Raw). Port prüfen: Raw-Query ist meist 10011, nicht der Sprachport.')
    }
    // Begrüßungszeile(n) bis zur ersten Pause verwerfen
    await q.nextLine(deadline).catch(() => '')
    return q
  }

  /** Befehl senden; Antwort als Einträge. Fehler-ID ≠ 0 wirft TsQueryError (1281 „database empty result set“ = leere Liste). */
  send(cmd: string, params: Record<string, string | number | undefined> = {}, flags: string[] = []): Promise<QueryRow[]> {
    const run = async () => {
      const wait = this.lastSent + this.minIntervalMs - Date.now()
      if (wait > 0) await sleep(wait)
      const line = buildCommand(cmd, params, flags)
      this.lines = []
      this.socket.write(`${line}\n`)
      this.lastSent = Date.now()
      const deadline = this.lastSent + this.timeoutMs
      const data: string[] = []
      for (;;) {
        const l = await this.nextLine(deadline)
        if (l.startsWith('notify')) continue
        if (l.startsWith('error ')) {
          const err = parseRows(l.slice(6))[0] ?? {}
          const id = Number(err.id ?? -1)
          if (id === 0) return data.flatMap(parseRows)
          if (id === 1281) return []
          const extra = err.extra_msg ? ` (${err.extra_msg})` : err.failed_permid ? ` (fehlendes Recht ${err.failed_permid})` : ''
          throw new TsQueryError(`TeamSpeak: ${err.msg ?? 'Fehler'}${extra} bei „${cmd}“`, id, cmd)
        }
        data.push(l)
      }
    }
    const p = this.queue.then(run, run)
    this.queue = p.catch(() => undefined)
    return p
  }

  close() {
    try {
      if (!this.socket.destroyed) this.socket.end('quit\n')
    }
    catch { /* egal */ }
    setTimeout(() => this.socket.destroy(), 200).unref()
  }
}
