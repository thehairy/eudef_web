import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import * as schema from './schema/index.ts'

export const SESSION_UTC = 'SET time_zone = \'+00:00\''

/** Prozent-Kodierung auflösen; ein einzelnes `%` ohne zwei Hex-Zeichen bleibt stehen statt URIError zu werfen. */
function decodeLenient(v: string): string {
  try {
    return decodeURIComponent(v)
  }
  catch {
    return v.replace(/%([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(Number.parseInt(h, 16)))
  }
}

/** Leerzeichen und umschließende Anführungszeichen entfernen (z. B. aus einem Hosting-Panel kopiert) */
function cleanUrl(url: string): string {
  return url.trim().replace(/^(['"])(.*)\1$/, '$2')
}

/**
 * Datenbank-URL (mysql://benutzer:passwort@host:port/datenbank?option=wert) in mysql2-Optionen zerlegen.
 * Wie mysql2 selbst, aber ohne Absturz bei einem `%` im Passwort, das nicht prozent-kodiert wurde.
 */
export function parseDatabaseUrl(url: string) {
  const u = new URL(cleanUrl(url))
  const options: Record<string, unknown> = {
    host: decodeLenient(u.hostname.startsWith('[') ? u.hostname.slice(1, -1) : u.hostname),
    port: u.port ? Number.parseInt(u.port, 10) : 3306,
    database: decodeLenient(u.pathname.slice(1)),
    user: decodeLenient(u.username),
    password: decodeLenient(u.password),
  }
  for (const [key, value] of u.searchParams) {
    if (key in options) continue
    try {
      options[key] = JSON.parse(value)
    }
    catch {
      options[key] = value
    }
  }
  return options
}

/** Beschreibung der URL für Logs, ohne Passwort: Benutzer, Host, Datenbank, Länge des Passworts */
export function describeDatabaseUrl(url: string): string {
  try {
    const o = parseDatabaseUrl(url)
    const pw = String(o.password ?? '')
    const extra = Object.keys(o).filter(k => !['host', 'port', 'database', 'user', 'password'].includes(k))
    return `${String(o.user)}@${String(o.host)}:${String(o.port)}/${String(o.database)} (Passwort: ${pw.length} Zeichen${extra.length ? `, Optionen: ${extra.join(', ')}` : ''})`
  }
  catch (e) {
    return `keine gültige URL (${e instanceof Error ? e.message : String(e)}, ${url.length} Zeichen, beginnt mit „${url.slice(0, 8)}“)`
  }
}

export interface DbOptions {
  url: string
  /** Größe des Verbindungspools. Für die Website reichen wenige Verbindungen. */
  connectionLimit?: number
}

/**
 * Erzeugt Pool und Drizzle-Instanz. Zeitpunkte gehen als UTC über die Leitung
 * (timezone 'Z'), die Umrechnung nach Europe/Berlin macht die Anwendung.
 * Jede Verbindung stellt ihre Sitzung auf UTC, damit `CURRENT_TIMESTAMP` (Standardwerte von createdAt/updatedAt)
 * auch dann UTC schreibt, wenn der Datenbankserver in Ortszeit läuft – auf Shared Hosting lässt sich das nicht global setzen.
 */
export function createDb({ url, connectionLimit = 10 }: DbOptions) {
  const pool = mysql.createPool({
    // Leere URL: Optionen von mysql2 (Tests, die ohne Datenbank übersprungen werden, legen den Pool trotzdem an)
    ...(url ? parseDatabaseUrl(url) : {}),
    connectionLimit,
    timezone: 'Z',
    dateStrings: ['DATE'],
    charset: 'utf8mb4_0900_ai_ci',
  })
  pool.pool.on('connection', (conn) => {
    // Läuft vor der ersten Abfrage dieser Verbindung (mysql2 arbeitet Abfragen je Verbindung der Reihe nach ab)
    conn.query(SESSION_UTC, (err: Error | null) => {
      if (err) console.error('[db] Zeitzone der Sitzung nicht gesetzt:', err)
    })
  })
  const db = drizzle(pool, { schema, mode: 'default', casing: 'snake_case' })
  // Deadlocks bei gleichzeitigen Transaktionen rollt MySQL vollständig zurück; die Doku empfiehlt Wiederholen.
  // Transaktionen hier schreiben nur in die DB, deshalb ist ein erneuter Lauf gefahrlos.
  const transaction = db.transaction.bind(db)
  db.transaction = (async (...args: Parameters<typeof transaction>) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await transaction(...args)
      }
      catch (e) {
        if (attempt >= 4 || !isDeadlock(e)) throw e
        await new Promise(r => setTimeout(r, 20 * attempt + Math.random() * 30))
      }
    }
  }) as typeof transaction
  return { db, pool }
}

/** ER_LOCK_DEADLOCK, auch verpackt als cause eines Query-Fehlers */
export function isDeadlock(e: unknown): boolean {
  for (let c: unknown = e; c; c = (c as { cause?: unknown }).cause) {
    const code = (c as { code?: string }).code
    if (code === 'ER_LOCK_DEADLOCK') return true
  }
  return false
}

export type Database = ReturnType<typeof createDb>['db']
