/**
 * Datenbank-Sicherung (SQL-Datei) gegen eine echte MySQL: eine Probe-Tabelle mit schwierigen Werten sichern, löschen,
 * die Datei einspielen und vergleichen. Ohne DATABASE_URL übersprungen.
 */
import { PassThrough } from 'node:stream'
import { afterAll, describe, expect, it } from 'vitest'
import { createDb } from '@eudef/db'
import { columnKind, quote, sqlLiteral, writeBackup } from '../../server/lib/db-backup.ts'

const url = process.env.DATABASE_URL

describe('Sicherung: Werte als SQL', () => {
  it('maskiert Texte wie MySQL, Zahlen roh, Binäres als Hex', () => {
    expect(quote('O\'Reilly "x" \\ \n\r\t\0\x1A')).toBe('\'O\\\'Reilly \\"x\\" \\\\ \\n\\r\\t\\0\\Z\'')
    expect(sqlLiteral(Buffer.from('42'), 'num')).toBe('42')
    expect(sqlLiteral(Buffer.from('-1.50'), 'num')).toBe('-1.50')
    expect(sqlLiteral(Buffer.from([0, 255, 16]), 'bin')).toBe('0x00ff10')
    expect(sqlLiteral(Buffer.alloc(0), 'bin')).toBe('\'\'')
    expect(sqlLiteral(null, 'text')).toBe('NULL')
    expect(sqlLiteral(Buffer.from('Grüße ✓'), 'text')).toBe('\'Grüße ✓\'')
    expect(columnKind('MEDIUMBLOB')).toBe('bin')
    expect(columnKind('decimal')).toBe('num')
    expect(columnKind('json')).toBe('text')
  })
})

describe.skipIf(!url)('Sicherung gegen MySQL', () => {
  const table = `zz_backup_probe_${Date.now().toString(36)}`
  const { pool } = createDb({ url: url ?? '', connectionLimit: 2 })

  afterAll(async () => {
    await pool.query(`DROP TABLE IF EXISTS \`${table}\``)
    await pool.end()
  })

  it('sichern, löschen, einspielen: gleiche Zeilen', async () => {
    await pool.query(`CREATE TABLE \`${table}\` (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      txt TEXT NULL, js JSON NULL, bin MEDIUMBLOB NULL, at DATETIME(3) NULL, day DATE NULL, num DECIMAL(10,2) NULL,
      big BIGINT NULL, flag TINYINT(1) NOT NULL DEFAULT 0, created DATETIME(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
      len INT AS (CHAR_LENGTH(txt)) VIRTUAL
    )`)
    await pool.query(`INSERT INTO \`${table}\` (id, txt, js, bin, at, day, num, big, flag) VALUES ?`, [[
      [0, 'Null-ID', null, null, null, null, null, null, 0],
      [5, 'O\'Reilly "x" \\ Zeile\nzwei\ttab ✓ Grüße', JSON.stringify({ a: 'b\'c', n: [1, 2] }), Buffer.from([0, 1, 2, 255]), '2026-12-08 21:30:00.123', '2028-02-29', '-12.50', '9007199254740993', 1],
      [6, '', '[]', Buffer.alloc(0), null, null, '0.00', '-1', 0],
    ]])
    const before = await pool.query(`SELECT id, txt, js, HEX(bin) AS bin, at, day, num, CAST(big AS CHAR) AS big, flag, created, len FROM \`${table}\` ORDER BY id`)

    const out = new PassThrough()
    const parts: Buffer[] = []
    out.on('data', (c: Buffer) => parts.push(c))
    const stats = await writeBackup(url!, out, 'Test', new Date('2026-12-08T21:00:00Z'), [table])
    out.end()
    const dump = Buffer.concat(parts).toString('utf8')
    expect(stats).toMatchObject({ tables: 1, rows: 3 })
    expect(dump).toContain(`CREATE TABLE \`${table}\``)
    expect(dump).not.toMatch(/INSERT INTO [^(]+\([^)]*`len`/)
    expect(dump.trimEnd().endsWith('-- Ende der Sicherung')).toBe(true)

    await pool.query(`DROP TABLE \`${table}\``)
    // Texte in der Datei tragen Zeilenumbrüche nur maskiert (\\n): jede Anweisung endet mit „;“ am Zeilenende
    const statements = dump.split(/;\n/).map(x => x.replace(/^(?:--[^\n]*\n|\n)+/, '').trim()).filter(Boolean).filter(x => !x.startsWith('--'))
    const conn = await pool.getConnection()
    try {
      for (const st of statements) await conn.query(st)
    }
    finally {
      conn.release()
    }
    const after = await pool.query(`SELECT id, txt, js, HEX(bin) AS bin, at, day, num, CAST(big AS CHAR) AS big, flag, created, len FROM \`${table}\` ORDER BY id`)
    expect(after[0]).toEqual(before[0])
  })
})
