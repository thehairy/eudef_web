import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import * as schema from './schema/index.ts'

export interface DbOptions {
  url: string
  /** Größe des Verbindungspools. Für die Website reichen wenige Verbindungen. */
  connectionLimit?: number
}

/**
 * Erzeugt Pool und Drizzle-Instanz. Zeitpunkte gehen als UTC über die Leitung
 * (timezone 'Z'), die Umrechnung nach Europe/Berlin macht die Anwendung.
 */
export function createDb({ url, connectionLimit = 10 }: DbOptions) {
  const pool = mysql.createPool({
    uri: url,
    connectionLimit,
    timezone: 'Z',
    dateStrings: ['DATE'],
    charset: 'utf8mb4_0900_ai_ci',
  })
  const db = drizzle(pool, { schema, mode: 'default', casing: 'snake_case' })
  return { db, pool }
}

export type Database = ReturnType<typeof createDb>['db']
