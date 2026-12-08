/*
 * Entwicklerportal › Datenbank-Sicherung als SQL-Datei (.sql.gz) zum Herunterladen, z. B. vor einem Deploy mit
 * Migration, wenn in Plesk keine Sicherung angelegt werden kann. Aufbau wie mysqldump: je Tabelle DROP + CREATE und
 * INSERTs in Blöcken; lässt sich in phpMyAdmin (Importieren) oder mit `mysql < datei.sql` einspielen.
 *
 * - Ein eigener Pool mit 1 Verbindung, eine Transaktion mit konsistentem Schnappschuss: alle Tabellen zeigen denselben
 *   Stand, das Portal läuft währenddessen normal weiter (InnoDB liest ohne Sperren).
 * - Werte kommen roh aus MySQL (keine Umrechnung in JS-Datum oder -Zahl): Zahlen unverändert, Texte/JSON/Zeiten
 *   maskiert, Binärdaten als Hex. Sitzung in UTC, wie das Portal.
 * - Gestreamt: Zeile für Zeile in gzip, nichts liegt ganz im Speicher.
 * - Anmeldesitzungen (Tabelle session) nur als Struktur: nach einem Einspielen meldet man sich neu an, und eine
 *   heruntergeladene Datei enthält keine gültigen Sitzungen.
 * - Darf: wer auf der Schreib-Liste der Datenbank steht (06 Datenbank); ist die Liste leer, jeder Superuser.
 */
import { once } from 'node:events'
import type { Writable } from 'node:stream'
import { createDb, eq, schema as s } from '@eudef/db'
import { loadWriterIds } from './db-connections.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { saveSetting } from './sanctions.ts'

/** Tabellen nur mit Struktur, ohne Zeilen */
export const BACKUP_STRUCTURE_ONLY = new Set(['session'])
const LAST_KEY = 'dev.lastBackup'
/** Höchstens so viele Zeichen je INSERT (phpMyAdmin und max_allowed_packet vertragen das gut) */
const INSERT_CHARS = 512 * 1024

/** Spaltenarten aus information_schema.DATA_TYPE */
const NUMERIC = new Set(['tinyint', 'smallint', 'mediumint', 'int', 'integer', 'bigint', 'decimal', 'numeric', 'float', 'double', 'real', 'year'])
const BINARY = new Set(['binary', 'varbinary', 'tinyblob', 'blob', 'mediumblob', 'longblob', 'bit', 'geometry', 'point', 'linestring', 'polygon'])
export type ColumnKind = 'num' | 'bin' | 'text'

export function columnKind(dataType: string): ColumnKind {
  const t = dataType.toLowerCase()
  return NUMERIC.has(t) ? 'num' : BINARY.has(t) ? 'bin' : 'text'
}

/** Rohwert aus MySQL als SQL-Literal: Zahlen unverändert, Binäres als Hex, alles andere maskiert (UTF-8) */
export function sqlLiteral(raw: Buffer | null, kind: ColumnKind): string {
  if (raw === null) return 'NULL'
  if (kind === 'bin') return raw.length ? `0x${raw.toString('hex')}` : '\'\''
  if (kind === 'num') {
    const v = raw.toString('latin1')
    if (/^-?[\d.e+-]+$/i.test(v)) return v
  }
  return quote(raw.toString('utf8'))
}

const ESCAPES: Record<string, string> = { '\0': '\\0', '\b': '\\b', '\t': '\\t', '\n': '\\n', '\r': '\\r', '\x1A': '\\Z', '"': '\\"', '\'': '\\\'', '\\': '\\\\' }

/** Text als SQL-String wie mysql_real_escape_string (die Sicherung setzt SQL_MODE ohne NO_BACKSLASH_ESCAPES) */
export function quote(text: string): string {
  // eslint-disable-next-line no-control-regex -- genau diese Steuerzeichen muss MySQL maskiert bekommen
  return `'${text.replace(/[\0\b\t\n\r\x1A"'\\]/g, c => ESCAPES[c]!)}'`
}

const ident = (name: string) => `\`${name.replace(/`/g, '``')}\``

export interface BackupStats { tables: number, rows: number, bytes: number, ms: number }

/** Darf diese Person eine Sicherung ziehen? */
export async function canBackup(db: Db, actor: Actor): Promise<boolean> {
  const writers = await loadWriterIds(db)
  return writers.length === 0 || writers.includes(actor.id)
}

export async function assertCanBackup(db: Db, actor: Actor) {
  if (!(await canBackup(db, actor))) throw new ServiceError('Sicherungen ziehen nur Personen auf der Schreib-Liste der Datenbank (06 Datenbank › Protokoll/Schreiben).', 403)
}

/** Schreibt die ganze Datenbank als SQL in `out` (UTF-8). Wirft bei Fehlern; `out` schließt der Aufrufer. */
export async function writeBackup(url: string, out: Writable, label: string, now = new Date(), only?: readonly string[]): Promise<BackupStats> {
  const started = Date.now()
  const { pool } = createDb({ url, connectionLimit: 1 })
  let bytes = 0
  const put = async (text: string) => {
    bytes += Buffer.byteLength(text)
    if (!out.write(text)) await once(out, 'drain')
  }
  let tables = 0
  let rows = 0
  try {
    const conn = await pool.getConnection()
    try {
      await conn.query('SET SESSION time_zone = \'+00:00\'')
      await conn.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ')
      await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
      const [[info]] = await conn.query('SELECT DATABASE() AS db, VERSION() AS v') as unknown as [{ db: string, v: string }[]]
      const [list] = await conn.query('SHOW FULL TABLES WHERE Table_type = \'BASE TABLE\'') as unknown as [Record<string, string>[]]
      const names = list.map(r => Object.values(r)[0]!).filter(n => !only || only.includes(n)).sort()
      await put([
        `-- EUDEF-Portal: Sicherung der Datenbank ${info?.db ?? '?'} (${info?.v ?? '?'})`,
        `-- Erstellt ${now.toISOString()} von ${label}, ${names.length} Tabellen, Zeiten in UTC`,
        '-- Einspielen: phpMyAdmin › Importieren, oder: mysql -u BENUTZER -p DATENBANK < datei.sql',
        `-- Anmeldesitzungen (${[...BACKUP_STRUCTURE_ONLY].join(', ')}) nur als Struktur: nach dem Einspielen neu anmelden.`,
        '',
        'SET NAMES utf8mb4;',
        'SET time_zone = \'+00:00\';',
        'SET FOREIGN_KEY_CHECKS = 0;',
        'SET UNIQUE_CHECKS = 0;',
        'SET SQL_MODE = \'NO_AUTO_VALUE_ON_ZERO\';',
        '',
      ].join('\n'))
      for (const name of names) {
        const [[create]] = await conn.query(`SHOW CREATE TABLE ${ident(name)}`) as unknown as [Record<string, string>[]]
        const ddl = create?.['Create Table']
        if (!ddl) continue
        tables++
        await put(`\n-- Tabelle ${name}\nDROP TABLE IF EXISTS ${ident(name)};\n${ddl};\n`)
        if (BACKUP_STRUCTURE_ONLY.has(name)) continue
        let head = ''
        let chunk: string[] = []
        let size = 0
        const flush = async () => {
          if (!chunk.length) return
          await put(`${head}\n${chunk.join(',\n')};\n`)
          chunk = []
          size = 0
        }
        // Spalten aus dem Schema: Art je Spalte, berechnete Spalten (VIRTUAL/STORED GENERATED; nicht DEFAULT_GENERATED) lassen sich nicht einfügen
        const [cols] = await conn.query(
          'SELECT COLUMN_NAME AS name, DATA_TYPE AS type, EXTRA AS extra FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION',
          [name],
        ) as unknown as [{ name: string, type: string, extra: string }[]]
        const insertable = cols.filter(c => !/\b(?:VIRTUAL|STORED) GENERATED\b/i.test(c.extra ?? ''))
        if (!insertable.length) continue
        const kinds = new Map(insertable.map(c => [c.name, columnKind(c.type)]))
        const list = insertable.map(c => ident(c.name)).join(', ')
        head = `INSERT INTO ${ident(name)} (${list}) VALUES`
        // Strom gibt es nur an der darunterliegenden (Callback-)Verbindung
        const core = conn.connection as unknown as { query: (o: object) => { stream: (o: { highWaterMark: number }) => NodeJS.ReadableStream } }
        const stream = core.query({
          sql: `SELECT ${list} FROM ${ident(name)}`,
          rowsAsArray: true,
          typeCast: (field: { name: string, buffer: () => Buffer | null }) => sqlLiteral(field.buffer(), kinds.get(field.name) ?? 'text'),
        }).stream({ highWaterMark: 200 })
        for await (const row of stream as AsyncIterable<string[]>) {
          const values = `(${row.join(', ')})`
          chunk.push(values)
          size += values.length
          rows++
          if (size >= INSERT_CHARS) await flush()
        }
        await flush()
      }
      await conn.query('COMMIT')
      await put('\nSET FOREIGN_KEY_CHECKS = 1;\nSET UNIQUE_CHECKS = 1;\n-- Ende der Sicherung\n')
    }
    finally {
      conn.release()
    }
  }
  finally {
    await pool.end().catch(() => {})
  }
  return { tables, rows, bytes, ms: Date.now() - started }
}

export interface LastBackup { at: string, by: string, tables: number, rows: number, bytes: number }

export async function lastBackup(db: Db): Promise<LastBackup | null> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, LAST_KEY))
  const v = row?.value as Partial<LastBackup> | null | undefined
  return v?.at ? { at: v.at, by: String(v.by ?? '?'), tables: Number(v.tables ?? 0), rows: Number(v.rows ?? 0), bytes: Number(v.bytes ?? 0) } : null
}

export async function recordBackup(db: Db, actor: Actor, stats: BackupStats, now = new Date()) {
  await saveSetting(db, actor.id, LAST_KEY, { at: now.toISOString(), by: actor.callsign, tables: stats.tables, rows: stats.rows, bytes: stats.bytes } satisfies LastBackup)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'db.backup', entity: 'database', entityId: null, data: { ...stats } })
}
