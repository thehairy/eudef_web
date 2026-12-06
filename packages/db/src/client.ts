import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import * as schema from './schema/index.ts'

export const SESSION_UTC = 'SET time_zone = \'+00:00\''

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
    uri: url,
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
