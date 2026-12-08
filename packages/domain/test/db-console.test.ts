import { describe, expect, it } from 'vitest'
import {
  checkRawSql, checkReadSql, checkWriteSql, classifySql, DB_CONNECTION_KEY, dbRawNeedsConfirm, isTransactionalEngine, dbConnectionKeyFor, DB_WRITE, dbWriteNeedsConfirm, DB_CONSOLE, dbLabelColumn, dbToCsv, dbToJson, formatDbFilters, isProtectedColumn, parseDbFilters, tokenizeSql,
} from '../src/db-console.ts'

const opts = { protectedTables: new Set(['session', 'push_subscription', 'github_repo']) }
const ok = (sql: string) => {
  const r = checkReadSql(sql, opts)
  if (!r.ok) throw new Error(`abgelehnt: ${r.reason}`)
  return r
}
const no = (sql: string) => {
  const r = checkReadSql(sql, opts)
  if (r.ok) throw new Error(`durchgelassen: ${sql}`)
  return r
}

describe('tokenizeSql', () => {
  it('Wörter, Bezeichner, Zeichenketten, Kommentare', () => {
    const r = tokenizeSql('SELECT `a b`, \'x\'\'y\' -- weg\n# auch weg\n/* weg */ FROM t WHERE n = 1.5')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.tokens.map(t => `${t.type}:${t.value}`)).toEqual([
      'word:SELECT', 'quoted:a b', 'punct:,', 'string:x\'y', 'word:FROM', 'word:T', 'word:WHERE', 'word:N', 'punct:=', 'number:1.5',
    ])
  })
  it('Klammertiefe', () => {
    const r = tokenizeSql('SELECT (SELECT 1 LIMIT 1) LIMIT 2')
    if (!r.ok) throw new Error('x')
    expect(r.tokens.filter(t => t.value === 'LIMIT').map(t => t.depth)).toEqual([1, 0])
  })
  it('offene Zeichenkette, ausführbarer Kommentar', () => {
    expect(tokenizeSql('SELECT \'abc').ok).toBe(false)
    expect(tokenizeSql('SELECT /*!50000 1 */').ok).toBe(false)
    expect(tokenizeSql('SELECT /*M! 1 */').ok).toBe(false)
  })
  it('lange Eingaben laufen in einem Durchgang', () => {
    const t = Date.now()
    tokenizeSql(`SELECT ${'\''.repeat(1)}${'\\\''.repeat(50_000)}'`)
    tokenizeSql('-'.repeat(100_000))
    expect(Date.now() - t).toBeLessThan(1000)
  })
})

describe('checkReadSql', () => {
  it('SELECT bekommt ein LIMIT, Semikolon fällt weg', () => {
    const r = ok('SELECT id, callsign FROM member;')
    expect(r.kind).toBe('select')
    expect(r.sql).toBe(`SELECT id, callsign FROM member\nLIMIT ${DB_CONSOLE.maxRows + 1}`)
    expect(r.cappedAt).toBe(DB_CONSOLE.maxRows)
  })
  it('eigenes LIMIT bleibt, zu großes wird abgelehnt', () => {
    expect(ok('SELECT id FROM member LIMIT 10').sql).toBe('SELECT id FROM member LIMIT 10')
    expect(ok('SELECT id FROM member LIMIT 5, 10').cappedAt).toBeNull()
    expect(no('SELECT id FROM member LIMIT 5000').reason).toContain('Höchstens')
    expect(no('SELECT id FROM member LIMIT 1, 5000').reason).toContain('Höchstens')
    // LIMIT in Unterabfrage zählt nicht
    expect(ok('SELECT * FROM (SELECT id FROM member LIMIT 3) x').cappedAt).toBe(DB_CONSOLE.maxRows)
  })
  it('WITH, SHOW, EXPLAIN, DESCRIBE', () => {
    expect(ok('WITH x AS (SELECT 1) SELECT * FROM x').kind).toBe('select')
    expect(ok('SHOW TABLES').kind).toBe('show')
    expect(ok('SHOW TABLES').sql).toBe('SHOW TABLES')
    expect(ok('EXPLAIN SELECT 1').kind).toBe('explain')
    expect(ok('DESCRIBE member').kind).toBe('describe')
    expect(ok('desc member').kind).toBe('describe')
  })
  it('Struktur ändern ist gesperrt', () => {
    for (const s of ['ALTER TABLE member ADD x INT', 'DROP TABLE member', 'TRUNCATE member', 'CREATE TABLE x (a INT)', 'GRANT ALL ON *.* TO x', 'SELECT 1 INTO OUTFILE \'/tmp/x\'']) {
      expect(no(s).verdict).toBe('blocked')
    }
  })
  it('Schreiben kommt erst mit dem Schreibmodus', () => {
    for (const s of ['UPDATE member SET callsign = \'x\'', 'DELETE FROM session', 'INSERT INTO note VALUES (1)', 'REPLACE INTO x VALUES (1)', 'WITH a AS (SELECT 1) DELETE FROM note']) {
      const r = no(s)
      expect(r.verdict).toBe('refused')
      expect(r.reason).toContain('Schreibmodus')
    }
  })
  it('mehrere Anweisungen, SET, USE, Sperren, Prozeduren', () => {
    expect(no('SELECT 1; SELECT 2').reason).toContain('eine Anweisung')
    expect(no('SET @a = 1').verdict).toBe('refused')
    expect(no('USE mysql').verdict).toBe('refused')
    expect(no('SELECT id FROM member FOR UPDATE').reason).toContain('FOR UPDATE')
    expect(no('SELECT GET_LOCK(\'x\', 1)').verdict).toBe('refused')
    expect(no('CALL p()').verdict).toBe('refused')
    expect(no('SELECT 1 INTO @x').verdict).toBe('refused')
    expect(no('SELECT LOAD_FILE(\'/etc/passwd\')').verdict).toBe('refused')
    expect(no('').reason).toContain('Keine')
  })
  it('Systemdatenbanken', () => {
    expect(no('SELECT user FROM mysql.user').reason).toContain('mysql')
    expect(no('SELECT * FROM `performance_schema`.events_statements_history').reason).toContain('performance_schema')
    expect(no('SHOW GRANTS').verdict).toBe('refused')
    expect(ok('SELECT TABLE_NAME FROM information_schema.TABLES').kind).toBe('select')
  })
  it('geschützte Spalten nicht nennen, auch versteckt in Ausdrücken', () => {
    expect(no('SELECT token FROM github_repo').reason).toContain('token')
    expect(no('SELECT CONCAT(`ip`, \'\') FROM login_log').reason).toContain('ip')
    expect(no('SELECT s.id_hash FROM session s').reason).toContain('id_hash')
    expect(no('SELECT HEX(p256dh) FROM push_subscription').reason).toContain('p256dh')
    expect(no('SELECT "token" FROM github_repo').reason).toContain('token')
  })
  it('kein * auf Tabellen mit geschützten Spalten', () => {
    expect(no('SELECT * FROM session').reason).toContain('session')
    expect(no('SELECT s.* FROM session s').reason).toContain('session')
    expect(no('SELECT HEX(c3) FROM (SELECT * FROM session) AS x(c1, c2, c3)').reason).toContain('session')
    expect(ok('SELECT COUNT(*) FROM session').kind).toBe('select')
    expect(ok('SELECT id, 2 * 3 FROM session').kind).toBe('select')
    expect(ok('SELECT * FROM member').kind).toBe('select')
  })
  it('zu lang', () => {
    expect(no(`SELECT '${'x'.repeat(DB_CONSOLE.sqlMaxChars)}'`).reason).toContain('länger')
  })
})

describe('Helfer', () => {
  it('isProtectedColumn', () => {
    expect(isProtectedColumn('token')).toBe(true)
    expect(isProtectedColumn('access_token')).toBe(true)
    expect(isProtectedColumn('IP')).toBe(true)
    expect(isProtectedColumn('callsign')).toBe(false)
    expect(isProtectedColumn('ip_note')).toBe(false)
  })
  it('Filter aus der Adresse', () => {
    const f = parseDbFilters('callsign:contains:Fal|rank_id:null|x:bad:1|kind:eq')
    expect(f).toEqual([{ column: 'callsign', op: 'contains', value: 'Fal' }, { column: 'rank_id', op: 'null' }])
    expect(formatDbFilters(f)).toBe('callsign:contains:Fal|rank_id:null')
    expect(parseDbFilters('a:eq:x:y')).toEqual([{ column: 'a', op: 'eq', value: 'x:y' }])
    expect(parseDbFilters(undefined)).toEqual([])
  })
  it('dbLabelColumn', () => {
    expect(dbLabelColumn(['id', 'name', 'callsign'])).toBe('callsign')
    expect(dbLabelColumn(['id', 'title'])).toBe('title')
    expect(dbLabelColumn(['id', 'at'])).toBeNull()
  })
  it('CSV und JSON', () => {
    expect(dbToCsv(['a', 'b'], [[1, 'x;y'], [null, 'q"r']])).toBe('a;b\r\n1;"x;y"\r\n;"q""r"')
    expect(JSON.parse(dbToJson(['a'], [[1], [null]]))).toEqual([{ a: 1 }, { a: null }])
  })
})

describe('checkWriteSql (Schreibmodus)', () => {
  it('UPDATE mit WHERE: Tabelle und Vorher-Bedingung', () => {
    const r = checkWriteSql('UPDATE member SET callsign = \'Muster\' WHERE id = 7;')
    expect(r).toMatchObject({ ok: true, kind: 'update', table: 'member', tail: 'WHERE id = 7', hasWhere: true })
    if (r.ok) expect(r.sql).not.toContain(';')
  })
  it('DELETE ohne WHERE ist erlaubt, braucht aber Bestätigung', () => {
    const r = checkWriteSql('DELETE FROM `bingo_card`')
    expect(r).toMatchObject({ ok: true, kind: 'delete', table: 'bingo_card', tail: '', hasWhere: false })
    if (r.ok) expect(dbWriteNeedsConfirm(r, 3)).toBe(true)
    const w = checkWriteSql('DELETE FROM bingo_card WHERE id IN (1, 2) ORDER BY id LIMIT 2')
    expect(w).toMatchObject({ ok: true, tail: 'WHERE id IN (1, 2) ORDER BY id LIMIT 2' })
    if (w.ok) {
      expect(dbWriteNeedsConfirm(w, 2)).toBe(false)
      expect(dbWriteNeedsConfirm(w, DB_WRITE.confirmFrom)).toBe(true)
    }
  })
  it('INSERT nur mit Spaltenliste und VALUES', () => {
    expect(checkWriteSql('INSERT INTO rank (name) VALUES (\'A\'), (\'B\')')).toMatchObject({ ok: true, kind: 'insert', table: 'rank' })
    expect(checkWriteSql('INSERT INTO rank VALUES (1)')).toMatchObject({ ok: false, verdict: 'refused' })
    expect(checkWriteSql('INSERT INTO rank (name) SELECT callsign FROM member')).toMatchObject({ ok: false })
    expect(checkWriteSql('INSERT INTO rank (id, name) VALUES (1, \'x\') ON DUPLICATE KEY UPDATE name = \'y\'')).toMatchObject({ ok: false })
  })
  it('Joins, Aliase, Mehrfach-Anweisungen, REPLACE und Struktur bleiben draußen', () => {
    expect(checkWriteSql('UPDATE member m JOIN rank r ON r.id = m.rank_id SET m.note = 1')).toMatchObject({ ok: false, verdict: 'refused' })
    expect(checkWriteSql('DELETE FROM a USING a JOIN b')).toMatchObject({ ok: false })
    expect(checkWriteSql('DELETE FROM a WHERE id = 1; DELETE FROM b')).toMatchObject({ ok: false })
    expect(checkWriteSql('REPLACE INTO rank (name) VALUES (\'x\')')).toMatchObject({ ok: false })
    expect(checkWriteSql('UPDATE member SET x = 1 WHERE id IN (SELECT id FROM t); DROP TABLE member')).toMatchObject({ ok: false })
    expect(checkWriteSql('UPDATE member SET x = 1 WHERE id IN (SELECT id FROM t UNION SELECT 1 FROM (SELECT 1) x) AND 0 = (DROP)')).toMatchObject({ ok: false, verdict: 'blocked' })
    expect(checkWriteSql('SELECT 1')).toMatchObject({ ok: false })
    expect(checkWriteSql('UPDATE mysql.user SET x = 1')).toMatchObject({ ok: false })
  })
  it('Geschützte Spalten und zu große LIMITs', () => {
    expect(checkWriteSql('UPDATE session SET id_hash = \'x\' WHERE member_id = 1')).toMatchObject({ ok: false, verdict: 'refused' })
    expect(checkWriteSql('UPDATE member SET note = (SELECT token FROM github_repo LIMIT 1)')).toMatchObject({ ok: false })
    expect(checkWriteSql('DELETE FROM log LIMIT 5000')).toMatchObject({ ok: false })
  })
})

describe('dbConnectionKeyFor', () => {
  it('macht aus dem Namen einen Schlüssel für ?c= und das Protokoll', () => {
    expect(dbConnectionKeyFor('Arma 3', [])).toBe('arma-3')
    expect(dbConnectionKeyFor('Übungs-Server (Test)', [])).toBe('uebungs-server-test')
    expect(dbConnectionKeyFor('  ---  ', [])).toBe('db')
    expect(dbConnectionKeyFor('Ein sehr langer Name für eine Datenbank', [])).toBe('ein-sehr-langer-name-fue')
  })
  it('weicht belegten Schlüsseln und „portal“ aus', () => {
    expect(dbConnectionKeyFor('Arma 3', ['arma-3'])).toBe('arma-3-2')
    expect(dbConnectionKeyFor('Arma 3', ['arma-3', 'arma-3-2'])).toBe('arma-3-3')
    expect(dbConnectionKeyFor('Portal', [])).toBe('portal-2')
  })
  it('liefert immer einen gültigen Schlüssel', () => {
    for (const label of ['Arma 3', 'ÄÖÜ ß', '!!!', 'x'.repeat(80), 'Mods & Skripte']) {
      expect(dbConnectionKeyFor(label, [])).toMatch(DB_CONNECTION_KEY)
    }
  })
})

describe('classifySql', () => {
  it('Lesen, Daten, Struktur, Sonstiges', () => {
    expect(classifySql('select 1')).toEqual({ verb: 'SELECT', cls: 'read' })
    expect(classifySql('WITH x AS (SELECT 1) SELECT * FROM x')).toEqual({ verb: 'WITH', cls: 'read' })
    expect(classifySql('WITH x AS (SELECT 1) DELETE FROM t WHERE id IN (SELECT * FROM x)')).toEqual({ verb: 'WITH', cls: 'data' })
    expect(classifySql('  -- Kommentar\nreplace into t values (1)').cls).toBe('data')
    expect(classifySql('CREATE TABLE t (id int)').cls).toBe('structure')
    expect(classifySql('call aufraeumen()').cls).toBe('structure')
    expect(classifySql('SET @a = 1').cls).toBe('other')
    expect(classifySql('').cls).toBe('other')
  })
})

describe('checkRawSql (freie Anweisungen im Schreibmodus)', () => {
  const ext = { structure: true, foreignSchemas: ['eudef'] }
  const portal = { structure: false }
  const yes = (sql: string, o: Parameters<typeof checkRawSql>[1] = ext) => {
    const r = checkRawSql(sql, o)
    if (!r.ok) throw new Error(`abgelehnt: ${r.reason}`)
    return r
  }
  const nope = (sql: string, o: Parameters<typeof checkRawSql>[1] = ext) => {
    const r = checkRawSql(sql, o)
    if (r.ok) throw new Error(`durchgelassen: ${sql}`)
    return r
  }

  it('Weitere Verbindung: Struktur, Prozeduren und Wartung ohne Probelauf', () => {
    expect(yes('CREATE TABLE IF NOT EXISTS `spieler` (id INT PRIMARY KEY);')).toMatchObject({ kind: 'ddl', verb: 'CREATE', target: 'spieler', sql: 'CREATE TABLE IF NOT EXISTS `spieler` (id INT PRIMARY KEY)' })
    expect(yes('DROP TABLE IF EXISTS fahrzeuge')).toMatchObject({ kind: 'ddl', target: 'fahrzeuge' })
    expect(yes('ALTER TABLE spieler ADD COLUMN geld INT')).toMatchObject({ kind: 'ddl', target: 'spieler' })
    expect(yes('ALTER TABLE spieler CHANGE geld bargeld INT')).toMatchObject({ kind: 'ddl' })
    expect(yes('TRUNCATE spieler')).toMatchObject({ kind: 'ddl', target: 'spieler' })
    expect(yes('CREATE UNIQUE INDEX uid_idx ON spieler (uid)')).toMatchObject({ target: 'spieler' })
    expect(yes('CREATE OR REPLACE VIEW aktive AS SELECT * FROM spieler')).toMatchObject({ target: 'aktive' })
    expect(yes('CALL aufraeumen()')).toMatchObject({ kind: 'ddl', target: 'aufraeumen' })
    expect(yes('OPTIMIZE TABLE spieler')).toMatchObject({ kind: 'ddl', target: 'spieler' })
  })

  it('Daten ändern ohne Vorher-Stand: auch Joins, INSERT … SELECT, REPLACE', () => {
    expect(yes('INSERT INTO log (n) SELECT name FROM spieler')).toMatchObject({ kind: 'raw', verb: 'INSERT', target: 'log', hasWhere: true })
    expect(yes('UPDATE spieler s JOIN fahrzeuge f ON f.owner = s.id SET s.geld = 0 WHERE f.kaputt = 1')).toMatchObject({ kind: 'raw', target: 'spieler', hasWhere: true })
    expect(yes('DELETE FROM spieler')).toMatchObject({ hasWhere: false })
    expect(yes('UPDATE t SET a = (SELECT 1 FROM u WHERE u.id = 2)')).toMatchObject({ hasWhere: false })
    expect(yes('REPLACE INTO t (id, a) VALUES (1, 2)')).toMatchObject({ kind: 'raw', target: 't' })
    expect(yes('UPDATE arma.spieler SET geld = 1 WHERE id = 1')).toMatchObject({ target: 'arma.spieler' })
    expect(yes('INSERT INTO t (a) SELECT x FROM y').names).toEqual(expect.arrayContaining(['t', 'y']))
  })

  it('Portal: Daten ja, Struktur nie, geschützte Spalten nie', () => {
    expect(yes('INSERT INTO db_saved_query (name, statement) SELECT name, statement FROM db_saved_query WHERE id = 1', portal)).toMatchObject({ kind: 'raw' })
    expect(nope('DROP TABLE member', portal)).toMatchObject({ verdict: 'blocked', reason: expect.stringContaining('Migration') })
    expect(nope('CALL x()', portal).verdict).toBe('blocked')
    expect(nope('INSERT INTO notiz (text) SELECT token FROM session', portal).reason).toContain('geschützt')
    // Bei weiteren Verbindungen sind das fremde Daten: kein Namensschutz
    expect(yes('UPDATE konten SET token = NULL WHERE id = 3').kind).toBe('raw')
  })

  it('Immer gesperrt: Rechte, Datenbanken, Dateien, Server, Transaktionen, Sitzung', () => {
    expect(nope('GRANT ALL ON *.* TO x').verdict).toBe('blocked')
    expect(nope('CREATE USER x IDENTIFIED BY \'y\'').verdict).toBe('blocked')
    expect(nope('DROP ROLE leser').verdict).toBe('blocked')
    expect(nope('DROP DATABASE arma').reason).toContain('Hoster')
    expect(nope('CREATE SCHEMA neu').verdict).toBe('blocked')
    expect(nope('LOAD DATA INFILE \'/etc/passwd\' INTO TABLE t').verdict).toBe('blocked')
    expect(nope('INSERT INTO t SELECT * FROM u INTO OUTFILE \'/tmp/x\'').verdict).toBe('blocked')
    expect(nope('CREATE FUNCTION f RETURNS STRING SONAME \'x.so\'').verdict).toBe('blocked')
    expect(nope('SHUTDOWN').verdict).toBe('blocked')
    expect(nope('KILL 12').verdict).toBe('blocked')
    expect(nope('FLUSH PRIVILEGES').verdict).toBe('blocked')
    expect(nope('CREATE TABLESPACE ts ADD DATAFILE \'x\'').verdict).toBe('blocked')
    expect(nope('START TRANSACTION').reason).toContain('Transaktionen')
    expect(nope('COMMIT').verdict).toBe('refused')
    expect(nope('USE mysql').reason).toContain('USE')
    expect(nope('SET GLOBAL max_connections = 1').reason).toContain('SET')
    expect(nope('LOCK TABLES t WRITE').verdict).toBe('refused')
    expect(nope('UPDATE t SET a = GET_LOCK(\'x\', 1)').reason).toContain('GET_LOCK')
    expect(nope('UPDATE mysql.user SET x = 1').reason).toContain('Systemdatenbank')
    expect(nope('DELETE FROM information_schema.tables').reason).toContain('Systemdatenbank')
    expect(nope('DROP TABLE eudef.member').reason).toContain('Portal')
    expect(nope('DROP TABLE `EUDEF`.member').reason).toContain('Portal')
    expect(nope('CREATE TABLE a (id int); DROP TABLE b').reason).toContain('eine Anweisung')
    expect(nope('/*!50000 DROP TABLE x */').verdict).toBe('refused')
    expect(nope('SELECT 1').reason).toContain('Ausführen')
    expect(nope('FOO bar').verdict).toBe('refused')
  })

  it('Bestätigen und Engines', () => {
    expect(dbRawNeedsConfirm({ kind: 'ddl', hasWhere: true }, 0)).toBe(true)
    expect(dbRawNeedsConfirm({ kind: 'raw', hasWhere: false }, 1)).toBe(true)
    expect(dbRawNeedsConfirm({ kind: 'raw', hasWhere: true }, DB_WRITE.confirmFrom)).toBe(true)
    expect(dbRawNeedsConfirm({ kind: 'raw', hasWhere: true }, 3)).toBe(false)
    expect(isTransactionalEngine('InnoDB')).toBe(true)
    expect(isTransactionalEngine('MyISAM')).toBe(false)
    expect(isTransactionalEngine('Aria')).toBe(false)
    expect(isTransactionalEngine(null)).toBe(false)
  })

  it('Lesepfad: Struktur bei weiteren Verbindungen verweist auf den Schreibmodus', () => {
    const r = checkReadSql('DROP TABLE spieler', { protectedTables: new Set(), structureInWriteMode: true })
    expect(r).toMatchObject({ ok: false, verdict: 'refused', reason: expect.stringContaining('Schreibmodus') })
    expect(checkReadSql('GRANT ALL ON *.* TO x', { protectedTables: new Set(), structureInWriteMode: true })).toMatchObject({ verdict: 'blocked' })
  })
})
