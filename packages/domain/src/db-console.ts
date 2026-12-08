/*
 * Entwicklerportal › 06 Datenbank, Werkzeug Stufe 1 (nur lesen): Regeln ohne Datenbank.
 * Die harte Grenze ist der eigene Lese-Benutzer der Datenbank (NUXT_DATABASE_RO_URL) bzw. ersatzweise eine Transaktion
 * „READ ONLY“. Diese Prüfung davor lehnt zusätzlich ab, was in Stufe 1 nichts zu suchen hat, und schützt Spalten mit
 * Geheimnissen (Tokens, Sitzungs-IDs, IPs, Push-Schlüssel): Freies SQL verliert bei Ausdrücken die Herkunft einer
 * Spalte (`SELECT CONCAT(token, '')`), deshalb lehnt die Prüfung jede Abfrage ab, die eine geschützte Spalte nennt oder
 * auf einer Tabelle mit geschützten Spalten `*` benutzt. Was sie nicht sicher lesen kann (ausführbare Kommentare
 * `/*! … *\/`, mehrere Anweisungen, offene Zeichenketten), lehnt sie ebenfalls ab.
 */

export const DB_CONSOLE = {
  /** Zeitlimit je Abfrage */
  timeoutMs: 10_000,
  /** höchstens so viele Zeilen im Ergebnis */
  maxRows: 1000,
  /** Zeilen je Seite im Datagrid */
  pageSize: 100,
  /** Länge einer Abfrage */
  sqlMaxChars: 20_000,
  /** Protokoll so lange aufbewahren */
  logKeepDays: 180,
  /** Datensatz: Zeilen je Tabelle, Tabellen insgesamt, Schlüssel je Ebene */
  bundleRows: 100,
  bundleGroups: 60,
  bundleKeys: 1000,
  /** Länge einer Zelle im Ergebnis, darüber gekürzt */
  cellMaxChars: 2000,
} as const

/* ---------- Geschützte Spalten ---------- */

/** Spalten mit Geheimnissen oder Verbindungsdaten: nie im Browser, nicht in freiem SQL */
export const DB_PROTECTED_COLUMNS: readonly string[] = ['token', 'id_hash', 'ip', 'code_hash', 'endpoint', 'endpoint_hash', 'p256dh', 'auth']
const PROTECTED_PATTERN = /token|secret|passw/i

export function isProtectedColumn(name: string): boolean {
  const n = name.toLowerCase()
  return DB_PROTECTED_COLUMNS.includes(n) || PROTECTED_PATTERN.test(n)
}

/** Anzeige statt des Werts */
export const DB_PROTECTED_TEXT = 'geschützt'

/* ---------- Zerlegen ---------- */

export type SqlTokenType = 'word' | 'quoted' | 'string' | 'number' | 'punct'

export interface SqlToken {
  type: SqlTokenType
  /** Wörter in Großbuchstaben, Bezeichner ohne Backticks, Zeichenketten ohne Anführungszeichen */
  value: string
  /** Klammertiefe vor dem Zeichen */
  depth: number
  /** Stelle im Text (Anfang, Ende), für Bezeichner in Originalschreibung und Teilstücke wie die WHERE-Klausel */
  start: number
  end: number
}

export type TokenizeResult = { ok: true, tokens: SqlToken[] } | { ok: false, reason: string }

const isWordChar = (c: string) => /[\w$]/.test(c) || c.charCodeAt(0) > 127

/**
 * Zerlegt SQL in Wörter, Bezeichner, Zeichenketten, Zahlen und Zeichen; Kommentare fallen weg.
 * Läuft in einem Durchgang über die Zeichen (keine Regeln mit Rückverfolgung).
 */
export function tokenizeSql(sql: string): TokenizeResult {
  const tokens: SqlToken[] = []
  let depth = 0
  let i = 0
  const n = sql.length
  while (i < n) {
    const c = sql[i]!
    const next = sql[i + 1] ?? ''
    if (/\s/.test(c)) {
      i++
      continue
    }
    // Kommentare: -- bis Zeilenende (MySQL verlangt ein Leerzeichen danach), # bis Zeilenende, /* … */
    if ((c === '-' && next === '-' && /[\s]|^$/.test(sql[i + 2] ?? '')) || c === '#') {
      const end = sql.indexOf('\n', i)
      i = end < 0 ? n : end + 1
      continue
    }
    if (c === '/' && next === '*') {
      // /*! … */ und /*M! … */ führt MySQL bzw. MariaDB aus: nicht sicher lesbar
      if (sql[i + 2] === '!' || (sql[i + 2] === 'M' && sql[i + 3] === '!')) return { ok: false, reason: 'Ausführbare Kommentare /*! … */ sind nicht erlaubt.' }
      const end = sql.indexOf('*/', i + 2)
      if (end < 0) return { ok: false, reason: 'Kommentar ohne Ende.' }
      i = end + 2
      continue
    }
    if (c === '\'' || c === '"' || c === '`') {
      let j = i + 1
      let value = ''
      let closed = false
      while (j < n) {
        const d = sql[j]!
        if (d === '\\' && c !== '`') {
          value += sql[j + 1] ?? ''
          j += 2
          continue
        }
        if (d === c) {
          if (sql[j + 1] === c) {
            value += c
            j += 2
            continue
          }
          closed = true
          j++
          break
        }
        value += d
        j++
      }
      if (!closed) return { ok: false, reason: c === '`' ? 'Bezeichner ohne schließendes `.' : 'Zeichenkette ohne Ende.' }
      // "…" behandeln wir wie einen Bezeichner, falls der Server ANSI_QUOTES nutzt
      tokens.push({ type: c === '\'' ? 'string' : 'quoted', value, depth, start: i, end: j })
      i = j
      continue
    }
    if (/\d/.test(c) || (c === '.' && /\d/.test(next))) {
      let j = i + 1
      while (j < n && /[\w.]/.test(sql[j]!)) j++
      tokens.push({ type: 'number', value: sql.slice(i, j), depth, start: i, end: j })
      i = j
      continue
    }
    if (isWordChar(c)) {
      let j = i + 1
      while (j < n && isWordChar(sql[j]!)) j++
      tokens.push({ type: 'word', value: sql.slice(i, j).toUpperCase(), depth, start: i, end: j })
      i = j
      continue
    }
    if (c === '(') {
      tokens.push({ type: 'punct', value: c, depth, start: i, end: i + 1 })
      depth++
      i++
      continue
    }
    if (c === ')') {
      depth = Math.max(0, depth - 1)
      tokens.push({ type: 'punct', value: c, depth, start: i, end: i + 1 })
      i++
      continue
    }
    // mehrzeichige Operatoren brauchen wir nicht einzeln
    tokens.push({ type: 'punct', value: c, depth, start: i, end: i + 1 })
    i++
  }
  return { ok: true, tokens }
}

/* ---------- Prüfen ---------- */

export type DbReadKind = 'select' | 'show' | 'explain' | 'describe'

export type DbCheck
  = | { ok: true, kind: DbReadKind, sql: string, cappedAt: number | null }
    | { ok: false, verdict: 'refused' | 'blocked', reason: string }

/** Ändern die Struktur oder den Server: im Lesepfad immer gesperrt (im Schreibmodus entscheidet checkRawSql) */
const BLOCKED_WORDS = new Set([
  'CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'RENAME', 'GRANT', 'REVOKE', 'LOAD', 'OUTFILE', 'DUMPFILE', 'SHUTDOWN', 'INSTALL',
  'UNINSTALL', 'FLUSH', 'RESET', 'KILL', 'PURGE', 'CHANGE',
])
/** Schreiben Daten: kommt mit Stufe 2 (Schreibmodus) */
const WRITE_WORDS = new Set(['INSERT', 'UPDATE', 'DELETE', 'REPLACE', 'UPSERT', 'MERGE'])
/** Weder lesen noch sinnvoll in der Konsole */
const REFUSED_WORDS = new Map<string, string>([
  ['INTO', '„INTO“ schreibt in Variablen oder Dateien.'],
  ['LOCK', 'Sperren sind nicht erlaubt.'],
  ['UNLOCK', 'Sperren sind nicht erlaubt.'],
  ['HANDLER', 'HANDLER ist nicht erlaubt.'],
  ['CALL', 'Prozeduren sind nicht erlaubt.'],
  ['PREPARE', 'Vorbereitete Anweisungen sind nicht erlaubt.'],
  ['EXECUTE', 'Vorbereitete Anweisungen sind nicht erlaubt.'],
  ['DEALLOCATE', 'Vorbereitete Anweisungen sind nicht erlaubt.'],
  ['LOAD_FILE', 'Dateien lesen ist nicht erlaubt.'],
  ['GET_LOCK', 'Sperren sind nicht erlaubt.'],
  ['RELEASE_LOCK', 'Sperren sind nicht erlaubt.'],
  ['RELEASE_ALL_LOCKS', 'Sperren sind nicht erlaubt.'],
])
const START_WORDS: Record<string, DbReadKind> = { SELECT: 'select', WITH: 'select', SHOW: 'show', EXPLAIN: 'explain', DESCRIBE: 'describe', DESC: 'describe' }
/** Datenbanken des Servers selbst: nicht über die Konsole */
const SYSTEM_SCHEMAS = new Set(['MYSQL', 'PERFORMANCE_SCHEMA', 'SYS'])

export interface DbCheckOptions {
  /** Tabellen (klein geschrieben), die mindestens eine geschützte Spalte haben */
  protectedTables: ReadonlySet<string>
  /** Zeilenobergrenze, die angehängt bzw. eingesetzt wird */
  maxRows?: number
  /** Weitere Verbindung: CREATE/ALTER/DROP … gehen dort im Schreibmodus (statt „nur per Migration“) */
  structureInWriteMode?: boolean
}

/**
 * Darf diese Abfrage in Stufe 1 laufen? Ergebnis mit der auszuführenden Fassung: ohne Semikolon am Ende und bei SELECT
 * mit LIMIT (angehängt, oder ein größeres LIMIT auf die Obergrenze gesenkt), damit nie die ganze Tabelle in den Speicher
 * kommt. `cappedAt` sagt, ab welcher Zeilenzahl das Ergebnis abgeschnitten sein kann.
 */
export function checkReadSql(input: string, opts: DbCheckOptions): DbCheck {
  const max = opts.maxRows ?? DB_CONSOLE.maxRows
  const raw = String(input ?? '')
  if (raw.length > DB_CONSOLE.sqlMaxChars) return { ok: false, verdict: 'refused', reason: `Abfrage länger als ${DB_CONSOLE.sqlMaxChars} Zeichen.` }
  const tk = tokenizeSql(raw)
  if (!tk.ok) return { ok: false, verdict: 'refused', reason: tk.reason }
  let tokens = tk.tokens
  // Semikolons am Ende weg; eines davor = mehrere Anweisungen
  while (tokens.length && tokens.at(-1)!.type === 'punct' && tokens.at(-1)!.value === ';') tokens = tokens.slice(0, -1)
  if (!tokens.length) return { ok: false, verdict: 'refused', reason: 'Keine Anweisung.' }
  if (tokens.some(t => t.type === 'punct' && t.value === ';')) return { ok: false, verdict: 'refused', reason: 'Nur eine Anweisung je Lauf.' }

  const words = tokens.filter(t => t.type === 'word').map(t => t.value)
  const first = tokens[0]!
  const firstWord = first.type === 'word' ? first.value : ''
  if (opts.structureInWriteMode && ['CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'RENAME'].includes(firstWord)) {
    return { ok: false, verdict: 'refused', reason: `${firstWord} geht bei dieser Verbindung nur im Schreibmodus (freigegebene Personen).` }
  }
  const blocked = words.find(w => BLOCKED_WORDS.has(w))
  if (blocked) return { ok: false, verdict: 'blocked', reason: `${blocked} ist gesperrt: Die Struktur ändert nur eine Migration.` }
  if (WRITE_WORDS.has(firstWord) || (firstWord === 'WITH' && words.some(w => WRITE_WORDS.has(w)))) {
    return { ok: false, verdict: 'refused', reason: 'Ändern geht nur im Schreibmodus (freigegebene Personen). Hier nur SELECT, SHOW, EXPLAIN, DESCRIBE.' }
  }
  if (firstWord === 'SET' || firstWord === 'USE' || firstWord === 'TABLE' || firstWord === 'VALUES') {
    return { ok: false, verdict: 'refused', reason: `${firstWord} ist in der Konsole nicht erlaubt.` }
  }
  const kind = START_WORDS[firstWord]
  if (!kind) return { ok: false, verdict: 'refused', reason: 'Nur SELECT, WITH, SHOW, EXPLAIN und DESCRIBE.' }
  // FOR UPDATE / FOR SHARE / LOCK IN SHARE MODE sperren Zeilen
  for (let k = 0; k < tokens.length - 1; k++) {
    if (tokens[k]!.type === 'word' && tokens[k]!.value === 'FOR' && tokens[k + 1]!.type === 'word' && ['UPDATE', 'SHARE'].includes(tokens[k + 1]!.value)) {
      return { ok: false, verdict: 'refused', reason: 'FOR UPDATE/SHARE sperrt Zeilen und ist nicht erlaubt.' }
    }
  }
  if (words.some(w => WRITE_WORDS.has(w)) && kind !== 'show') {
    return { ok: false, verdict: 'refused', reason: 'Ändern geht nur im Schreibmodus (freigegebene Personen). Hier nur SELECT, SHOW, EXPLAIN, DESCRIBE.' }
  }
  for (const w of words) {
    const why = REFUSED_WORDS.get(w)
    if (why) return { ok: false, verdict: 'refused', reason: why }
  }
  // Systemdatenbanken (mysql.user, performance_schema …): Bezeichner gefolgt von einem Punkt
  for (let k = 0; k < tokens.length - 1; k++) {
    const t = tokens[k]!
    const isName = t.type === 'word' || t.type === 'quoted'
    if (isName && SYSTEM_SCHEMAS.has(t.value.toUpperCase()) && tokens[k + 1]!.value === '.') {
      return { ok: false, verdict: 'refused', reason: `Die Systemdatenbank ${t.value.toLowerCase()} ist nicht freigegeben.` }
    }
  }
  if (kind === 'show' && words.some(w => w === 'GRANTS' || w === 'PROCESSLIST' || w === 'ENGINE' || w === 'BINLOG' || w === 'RELAYLOG')) {
    return { ok: false, verdict: 'refused', reason: 'Dieses SHOW ist nicht freigegeben.' }
  }

  // Geschützte Spalten: nicht nennen, auf Tabellen mit solchen Spalten kein *
  const names = tokens.filter(t => t.type === 'word' || t.type === 'quoted').map(t => t.value.toLowerCase())
  const named = names.find(isProtectedColumn)
  if (named) return { ok: false, verdict: 'refused', reason: `Die Spalte „${named}“ ist geschützt (Geheimnis oder Verbindungsdaten) und in der Konsole nicht abfragbar.` }
  const touched = names.filter(nm => opts.protectedTables.has(nm))
  if (touched.length) {
    for (let k = 0; k < tokens.length; k++) {
      const t = tokens[k]!
      if (t.type !== 'punct' || t.value !== '*') continue
      const prev = tokens[k - 1]
      const after = tokens[k + 1]
      // * als Spaltenliste: nach SELECT, DISTINCT, Komma oder Punkt (t.*), nicht als Multiplikation und nicht COUNT(*)
      const star = !!prev && ((prev.type === 'word' && ['SELECT', 'DISTINCT', 'ALL'].includes(prev.value)) || prev.value === ',' || prev.value === '.')
      const countStar = prev?.value === '(' && after?.value === ')'
      if (star && !countStar) {
        return { ok: false, verdict: 'refused', reason: `${touched[0]} hat geschützte Spalten: bitte die Spalten einzeln nennen statt *.` }
      }
    }
  }

  // Auszuführende Fassung
  let sql = raw.trim()
  while (sql.endsWith(';')) sql = sql.slice(0, -1).trimEnd()
  let cappedAt: number | null = null
  if (kind === 'select') {
    const limitIdx = tokens.findIndex(t => t.type === 'word' && t.value === 'LIMIT' && t.depth === 0)
    if (limitIdx < 0) {
      sql = `${sql}\nLIMIT ${max + 1}`
      cappedAt = max
    }
    else {
      // LIMIT n | LIMIT o, n | LIMIT n OFFSET o: n prüfen
      const a = tokens[limitIdx + 1]
      const comma = tokens[limitIdx + 2]?.value === ','
      const countTok = comma ? tokens[limitIdx + 3] : a
      if (!countTok || countTok.type !== 'number' || !/^\d+$/.test(countTok.value)) {
        return { ok: false, verdict: 'refused', reason: 'LIMIT bitte als Zahl angeben.' }
      }
      if (Number(countTok.value) > max) {
        return { ok: false, verdict: 'refused', reason: `Höchstens ${max} Zeilen je Abfrage (LIMIT ${max}).` }
      }
    }
  }
  return { ok: true, kind, sql, cappedAt }
}

/* ---------- Schreiben (Stufe 2) ---------- */

export const DB_WRITE = {
  /** Mehr Zeilen auf einmal nur per Migration (so viele lassen sich auch rückgängig machen) */
  maxRows: 1000,
  /** Ab so vielen Zeilen (oder ohne WHERE) den Tabellennamen eintippen */
  confirmFrom: 100,
  /** Schreibmodus gilt so lange */
  modeMinutes: 15,
  /** Struktur, Prozeduren, Wartung (ohne Probelauf) dürfen so lange laufen; danach KILL QUERY, MySQL rollt das zurück */
  structureTimeoutMs: 30_000,
  /** Grund für den Schreibmodus */
  reasonMin: 5,
  reasonMax: 300,
} as const

export type DbWriteKind = 'update' | 'delete' | 'insert'

export type DbWriteCheck
  = | {
    ok: true
    kind: DbWriteKind
    /** Tabelle in Originalschreibung */
    table: string
    /** Text ab WHERE (bzw. ORDER BY/LIMIT) bis zum Ende, für die Vorher-Abfrage; '' = ganze Tabelle */
    tail: string
    hasWhere: boolean
    /** Anweisung ohne Semikolon */
    sql: string
  }
  | { ok: false, verdict: 'refused' | 'blocked', reason: string }

const nameOf = (sql: string, t: SqlToken | undefined) => (!t ? null : t.type === 'quoted' ? t.value : t.type === 'word' ? sql.slice(t.start, t.end) : null)

/**
 * Darf diese Änderung im Schreibmodus laufen? Nur eine einfache Anweisung auf genau eine Tabelle:
 * `UPDATE t SET … [WHERE …] [ORDER BY …] [LIMIT n]`, `DELETE FROM t [WHERE …] …` oder
 * `INSERT INTO t (Spalten) VALUES (…), …`. Keine Joins, kein INSERT … SELECT, kein ON DUPLICATE KEY, kein REPLACE;
 * Struktur bleibt gesperrt, geschützte Spalten bleiben tabu, Systemdatenbanken auch.
 */
export function checkWriteSql(input: string): DbWriteCheck {
  const raw = String(input ?? '')
  if (raw.length > DB_CONSOLE.sqlMaxChars) return { ok: false, verdict: 'refused', reason: `Anweisung länger als ${DB_CONSOLE.sqlMaxChars} Zeichen.` }
  const tk = tokenizeSql(raw)
  if (!tk.ok) return { ok: false, verdict: 'refused', reason: tk.reason }
  let tokens = tk.tokens
  while (tokens.length && tokens.at(-1)!.type === 'punct' && tokens.at(-1)!.value === ';') tokens = tokens.slice(0, -1)
  if (!tokens.length) return { ok: false, verdict: 'refused', reason: 'Keine Anweisung.' }
  if (tokens.some(t => t.type === 'punct' && t.value === ';')) return { ok: false, verdict: 'refused', reason: 'Nur eine Anweisung je Lauf.' }
  const words = tokens.filter(t => t.type === 'word').map(t => t.value)
  const blocked = words.find(w => BLOCKED_WORDS.has(w))
  if (blocked) return { ok: false, verdict: 'blocked', reason: `${blocked} ist gesperrt: Die Struktur ändert nur eine Migration.` }
  const first = tokens[0]!.type === 'word' ? tokens[0]!.value : ''
  if (first === 'REPLACE') return { ok: false, verdict: 'refused', reason: 'REPLACE löscht und legt neu an; bitte UPDATE oder INSERT.' }
  if (first !== 'UPDATE' && first !== 'DELETE' && first !== 'INSERT') return { ok: false, verdict: 'refused', reason: 'Im Schreibmodus: UPDATE, DELETE oder INSERT auf eine Tabelle.' }

  // Wörter, die hier nichts verloren haben (INTO nur direkt nach INSERT bzw. als Teil von DELETE … nicht)
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k]!
    if (t.type !== 'word') continue
    if (t.value === 'INTO' && k === 1 && first === 'INSERT') continue
    const why = REFUSED_WORDS.get(t.value)
    if (why) return { ok: false, verdict: 'refused', reason: why }
  }
  for (let k = 0; k < tokens.length - 1; k++) {
    const t = tokens[k]!
    if ((t.type === 'word' || t.type === 'quoted') && SYSTEM_SCHEMAS.has(t.value.toUpperCase()) && tokens[k + 1]!.value === '.') {
      return { ok: false, verdict: 'refused', reason: `Die Systemdatenbank ${t.value.toLowerCase()} ist nicht freigegeben.` }
    }
  }
  const named = tokens.filter(t => t.type === 'word' || t.type === 'quoted').map(t => t.value.toLowerCase()).find(isProtectedColumn)
  if (named) return { ok: false, verdict: 'refused', reason: `Die Spalte „${named}“ ist geschützt und lässt sich hier weder lesen noch ändern.` }

  let sql = raw.trim()
  while (sql.endsWith(';')) sql = sql.slice(0, -1).trimEnd()
  const topWord = (w: string) => tokens.findIndex(t => t.type === 'word' && t.value === w && t.depth === 0)
  const tailFrom = (from: number) => {
    const idx = ['WHERE', 'ORDER', 'LIMIT'].map(topWord).filter(i => i > from).sort((a, b) => a - b)[0]
    return idx === undefined ? '' : raw.slice(tokens[idx]!.start, tokens.at(-1)!.end)
  }
  const limitOk = () => {
    const li = topWord('LIMIT')
    if (li < 0) return true
    const n = tokens[li + 1]
    return !!n && n.type === 'number' && /^\d+$/.test(n.value) && Number(n.value) <= DB_WRITE.maxRows && tokens.length === li + 2
  }

  if (first === 'UPDATE') {
    const table = nameOf(raw, tokens[1])
    if (!table || ['LOW_PRIORITY', 'IGNORE'].includes(tokens[1]!.value)) return { ok: false, verdict: 'refused', reason: 'UPDATE ohne Zusätze: UPDATE tabelle SET …' }
    if (tokens[2]?.value === '.') return { ok: false, verdict: 'refused', reason: 'Bitte nur den Tabellennamen, ohne Datenbank davor.' }
    if (tokens[2]?.type !== 'word' || tokens[2].value !== 'SET') return { ok: false, verdict: 'refused', reason: 'Nur eine Tabelle je UPDATE (keine Joins, kein Alias): UPDATE tabelle SET …' }
    if (!limitOk()) return { ok: false, verdict: 'refused', reason: `LIMIT höchstens ${DB_WRITE.maxRows} und ganz am Ende.` }
    return { ok: true, kind: 'update', table, tail: tailFrom(2), hasWhere: topWord('WHERE') > 0, sql }
  }
  if (first === 'DELETE') {
    if (tokens[1]?.value !== 'FROM') return { ok: false, verdict: 'refused', reason: 'DELETE ohne Zusätze: DELETE FROM tabelle WHERE …' }
    const table = nameOf(raw, tokens[2])
    if (!table) return { ok: false, verdict: 'refused', reason: 'DELETE FROM tabelle WHERE …' }
    if (tokens[3] && !(tokens[3].type === 'word' && ['WHERE', 'ORDER', 'LIMIT'].includes(tokens[3].value))) {
      return { ok: false, verdict: 'refused', reason: 'Nur eine Tabelle je DELETE (keine Joins, kein USING, kein Alias).' }
    }
    if (!limitOk()) return { ok: false, verdict: 'refused', reason: `LIMIT höchstens ${DB_WRITE.maxRows} und ganz am Ende.` }
    return { ok: true, kind: 'delete', table, tail: tailFrom(2), hasWhere: topWord('WHERE') > 0, sql }
  }
  // INSERT INTO t (a, b) VALUES (…), (…)
  if (tokens[1]?.value !== 'INTO') return { ok: false, verdict: 'refused', reason: 'INSERT ohne Zusätze: INSERT INTO tabelle (spalten) VALUES (…)' }
  const table = nameOf(raw, tokens[2])
  if (!table || tokens[3]?.value !== '(') return { ok: false, verdict: 'refused', reason: 'Bitte die Spalten nennen: INSERT INTO tabelle (a, b) VALUES (…)' }
  const close = tokens.findIndex((t, k) => k > 3 && t.value === ')' && t.depth === 0)
  if (close < 0 || tokens[close + 1]?.type !== 'word' || !['VALUES', 'VALUE'].includes(tokens[close + 1]!.value)) {
    return { ok: false, verdict: 'refused', reason: 'Nur INSERT … VALUES (kein INSERT … SELECT, kein SET).' }
  }
  if (words.includes('SELECT') || words.includes('DUPLICATE')) return { ok: false, verdict: 'refused', reason: 'Nur INSERT … VALUES (kein SELECT, kein ON DUPLICATE KEY).' }
  return { ok: true, kind: 'insert', table, tail: '', hasWhere: false, sql }
}

/** Muss der Tabellenname eingetippt werden? (viele Zeilen oder ohne WHERE) */
export function dbWriteNeedsConfirm(check: { kind: DbWriteKind, hasWhere: boolean }, rows: number): boolean {
  return rows >= DB_WRITE.confirmFrom || (check.kind !== 'insert' && !check.hasWhere)
}

/* ---------- Freie Anweisungen im Schreibmodus ---------- */

const READ_VERBS = new Set(['SELECT', 'SHOW', 'EXPLAIN', 'DESCRIBE', 'DESC', 'TABLE', 'VALUES', 'HELP'])
const DATA_VERBS = new Set(['INSERT', 'UPDATE', 'DELETE', 'REPLACE'])
/** Struktur, Prozeduren und Wartung: nur bei weiteren Verbindungen, nie in der Portal-Datenbank */
const STRUCTURE_VERBS = new Set(['CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'RENAME', 'CALL', 'ANALYZE', 'OPTIMIZE', 'CHECK', 'CHECKSUM', 'REPAIR'])
const TX_VERBS = new Set(['BEGIN', 'START', 'COMMIT', 'ROLLBACK', 'SAVEPOINT', 'RELEASE', 'XA'])
const SERVER_VERBS = new Set(['SHUTDOWN', 'RESTART', 'KILL', 'FLUSH', 'RESET', 'PURGE', 'INSTALL', 'UNINSTALL', 'CHANGE', 'STOP', 'BINLOG', 'CACHE', 'CLONE', 'IMPORT'])
/** Was nach CREATE/ALTER/DROP/RENAME kommt und den ganzen Server oder Rechte betrifft */
const SERVER_OBJECTS = new Set(['SERVER', 'TABLESPACE', 'LOGFILE', 'RESOURCE', 'INSTANCE', 'UNDO'])
const OBJECT_WORDS = new Set(['DATABASE', 'SCHEMA', 'USER', 'ROLE', ...SERVER_OBJECTS, 'TABLE', 'TABLES', 'VIEW', 'INDEX', 'TRIGGER', 'PROCEDURE', 'FUNCTION', 'EVENT', 'SEQUENCE', 'PACKAGE'])
const FILE_WORDS = new Set(['OUTFILE', 'DUMPFILE', 'INFILE', 'LOAD_FILE', 'SONAME'])
const LOCK_FUNCTIONS = new Set(['GET_LOCK', 'RELEASE_LOCK', 'RELEASE_ALL_LOCKS'])
/** Davor stehende Zusätze, die beim Suchen des Tabellennamens übersprungen werden */
const TARGET_SKIP = new Set([
  'LOW_PRIORITY', 'DELAYED', 'HIGH_PRIORITY', 'IGNORE', 'QUICK', 'INTO', 'FROM', 'TABLE', 'TABLES', 'TEMPORARY', 'IF', 'NOT',
  'EXISTS', 'OR', 'REPLACE', 'ONLINE', 'OFFLINE', 'UNIQUE', 'FULLTEXT', 'SPATIAL', 'NO_WRITE_TO_BINLOG', 'LOCAL', 'VIEW', 'INDEX',
  'TRIGGER', 'PROCEDURE', 'FUNCTION', 'EVENT', 'SEQUENCE', 'ALGORITHM', 'UNDEFINED', 'MERGE', 'TEMPTABLE', 'SQL', 'SECURITY',
  'DEFINER', 'INVOKER', 'CURRENT_USER',
])

export type DbSqlClass = 'read' | 'data' | 'structure' | 'other'

/**
 * Grobe Einordnung für die Konsole: Lesendes läuft über den Lesepfad, Datenänderungen und Struktur im Schreibmodus über
 * den Schreibpfad. Entscheidet nichts über die Erlaubnis; das prüfen checkReadSql/checkWriteSql/checkRawSql.
 */
export function classifySql(input: string): { verb: string, cls: DbSqlClass } {
  const tk = tokenizeSql(String(input ?? ''))
  const first = tk.ok ? tk.tokens[0] : undefined
  if (!tk.ok || !first || first.type !== 'word') return { verb: '', cls: 'other' }
  const verb = first.value
  if (verb === 'WITH') {
    // WITH … UPDATE/DELETE ändert, WITH … SELECT liest
    return { verb, cls: tk.tokens.some(t => t.type === 'word' && t.depth === 0 && (t.value === 'UPDATE' || t.value === 'DELETE')) ? 'data' : 'read' }
  }
  if (READ_VERBS.has(verb)) return { verb, cls: 'read' }
  if (DATA_VERBS.has(verb)) return { verb, cls: 'data' }
  if (STRUCTURE_VERBS.has(verb)) return { verb, cls: 'structure' }
  return { verb, cls: 'other' }
}

export type DbRawKind = 'raw' | 'ddl'

export type DbRawCheck
  = | {
    ok: true
    /** raw = Daten ändern ohne Vorher-Stand (Probelauf möglich), ddl = Struktur/Prozedur/Wartung (kein Probelauf) */
    kind: DbRawKind
    verb: string
    /** Ziel, soweit erkennbar (für Anzeige und Protokoll) */
    target: string | null
    /** UPDATE/DELETE mit WHERE auf oberster Ebene; INSERT/REPLACE immer true */
    hasWhere: boolean
    /** Alle Bezeichner, klein geschrieben (für die Suche nach Tabellen ohne Transaktionen) */
    names: string[]
    sql: string
  }
  | { ok: false, verdict: 'refused' | 'blocked', reason: string }

export interface DbRawOptions {
  /** Struktur, Prozeduren, Wartung erlaubt: nur bei weiteren Verbindungen, nie in der Portal-Datenbank */
  structure: boolean
  /** Datenbanken, die über diese Verbindung nicht angesprochen werden dürfen (bei weiteren Verbindungen die Portal-Datenbank) */
  foreignSchemas?: readonly string[]
}

/**
 * Freie Anweisung im Schreibmodus: alles, was die einfache Prüfung (checkWriteSql) nicht abdeckt, z. B. INSERT … SELECT,
 * UPDATE mit Join, REPLACE und bei weiteren Verbindungen CREATE/ALTER/DROP/TRUNCATE. Immer gesperrt: Benutzer und Rechte,
 * ganze Datenbanken, Dateien auf dem Server, den Server steuern, Transaktionen, Sitzung (SET/USE) und Systemdatenbanken.
 * Weiterhin nur eine Anweisung je Lauf.
 */
export function checkRawSql(input: string, opts: DbRawOptions): DbRawCheck {
  const raw = String(input ?? '')
  if (raw.length > DB_CONSOLE.sqlMaxChars) return { ok: false, verdict: 'refused', reason: `Anweisung länger als ${DB_CONSOLE.sqlMaxChars} Zeichen.` }
  const tk = tokenizeSql(raw)
  if (!tk.ok) return { ok: false, verdict: 'refused', reason: tk.reason }
  let tokens = tk.tokens
  while (tokens.length && tokens.at(-1)!.type === 'punct' && tokens.at(-1)!.value === ';') tokens = tokens.slice(0, -1)
  if (!tokens.length) return { ok: false, verdict: 'refused', reason: 'Keine Anweisung.' }
  if (tokens.some(t => t.type === 'punct' && t.value === ';')) return { ok: false, verdict: 'refused', reason: 'Nur eine Anweisung je Lauf.' }
  const words = tokens.filter(t => t.type === 'word').map(t => t.value)
  const verb = tokens[0]!.type === 'word' ? tokens[0]!.value : ''
  const object = ['CREATE', 'ALTER', 'DROP', 'RENAME'].includes(verb) ? tokens.slice(1).find(t => t.type === 'word' && OBJECT_WORDS.has(t.value))?.value ?? '' : ''

  if (verb === 'LOAD' || words.some(w => FILE_WORDS.has(w))) return { ok: false, verdict: 'blocked', reason: 'Dateien auf dem Datenbankserver lesen oder schreiben ist gesperrt.' }
  if (verb === 'GRANT' || verb === 'REVOKE' || object === 'USER' || object === 'ROLE') return { ok: false, verdict: 'blocked', reason: 'Benutzer und Rechte verwaltet der Hoster (Plesk), nicht das Portal.' }
  if (object === 'DATABASE' || object === 'SCHEMA') return { ok: false, verdict: 'blocked', reason: 'Ganze Datenbanken legt der Hoster an oder löscht sie (Plesk), nicht das Portal.' }
  if (SERVER_VERBS.has(verb) || SERVER_OBJECTS.has(object)) return { ok: false, verdict: 'blocked', reason: 'Den Datenbankserver selbst steuert das Portal nicht.' }
  if (TX_VERBS.has(verb)) return { ok: false, verdict: 'refused', reason: 'Transaktionen steuert das Portal (Probelauf, dann ein COMMIT).' }
  if (verb === 'USE') return { ok: false, verdict: 'refused', reason: 'USE wechselt die Datenbank. Für eine andere Datenbank bitte eine eigene Verbindung anlegen.' }
  if (verb === 'SET') return { ok: false, verdict: 'refused', reason: 'SET wirkt nur für diesen einen Lauf (eigene Sitzung) und ist deshalb nicht erlaubt.' }
  const lockFn = words.find(w => LOCK_FUNCTIONS.has(w))
  if (lockFn || ['LOCK', 'UNLOCK', 'HANDLER', 'PREPARE', 'EXECUTE', 'DEALLOCATE', 'DO'].includes(verb)) {
    return { ok: false, verdict: 'refused', reason: `${lockFn ?? verb} ist in der Konsole nicht erlaubt.` }
  }
  // Systemdatenbanken und gesperrte fremde Datenbanken: Bezeichner gefolgt von einem Punkt
  const foreign = new Set((opts.foreignSchemas ?? []).map(n => n.toLowerCase()))
  for (let k = 0; k < tokens.length - 1; k++) {
    const t = tokens[k]!
    if ((t.type !== 'word' && t.type !== 'quoted') || tokens[k + 1]!.value !== '.') continue
    if (SYSTEM_SCHEMAS.has(t.value.toUpperCase()) || t.value.toUpperCase() === 'INFORMATION_SCHEMA') {
      return { ok: false, verdict: 'refused', reason: `Die Systemdatenbank ${t.value.toLowerCase()} ist nicht freigegeben.` }
    }
    if (foreign.has(t.value.toLowerCase())) return { ok: false, verdict: 'refused', reason: 'Die Portal-Datenbank bitte nur über die Verbindung „Portal“ ändern.' }
  }

  const { cls } = classifySql(raw)
  if (cls === 'read') return { ok: false, verdict: 'refused', reason: 'Lesende Anweisungen laufen über „Ausführen“ ohne Probelauf.' }
  if (cls === 'other') return { ok: false, verdict: 'refused', reason: `${verb || 'Das'} ist in der Konsole nicht erlaubt.` }
  if (cls === 'structure' && !opts.structure) {
    return { ok: false, verdict: 'blocked', reason: `${verb} ist in der Portal-Datenbank gesperrt: Die Struktur ändert nur eine Migration.` }
  }
  const names = tokens.filter(t => t.type === 'word' || t.type === 'quoted').map(t => t.value.toLowerCase())
  if (!opts.structure) {
    const named = names.find(isProtectedColumn)
    if (named) return { ok: false, verdict: 'refused', reason: `Die Spalte „${named}“ ist geschützt und lässt sich hier weder lesen noch ändern.` }
  }

  let sql = raw.trim()
  while (sql.endsWith(';')) sql = sql.slice(0, -1).trimEnd()
  const hasWhere = verb === 'INSERT' || verb === 'REPLACE' || tokens.some(t => t.type === 'word' && t.value === 'WHERE' && t.depth === 0)
  return { ok: true, kind: cls === 'structure' ? 'ddl' : 'raw', verb, target: rawTarget(raw, tokens, object), hasWhere, names: [...new Set(names)], sql }
}

/** Ziel einer freien Anweisung, soweit ohne Parser erkennbar: erster Name nach den Zusätzen (bei CREATE INDEX die Tabelle nach ON) */
function rawTarget(raw: string, tokens: readonly SqlToken[], object: string): string | null {
  if (tokens[0]?.value === 'WITH') return null
  let k = 1
  if (object === 'INDEX') {
    const on = tokens.findIndex(t => t.type === 'word' && t.value === 'ON')
    if (on > 0) k = on + 1
  }
  for (; k < tokens.length; k++) {
    const t = tokens[k]!
    if (t.type === 'punct' && (t.value === '=' || t.value === '@')) continue
    if (t.type === 'word' && TARGET_SKIP.has(t.value)) continue
    if (t.type === 'string') continue
    const first = nameOf(raw, t)
    if (!first) return null
    const dotted = tokens[k + 1]?.value === '.' ? nameOf(raw, tokens[k + 2]) : null
    return (dotted ? `${first}.${dotted}` : first).slice(0, 64)
  }
  return null
}

/** Muss bei einer freien Anweisung der Datenbankname eingetippt werden? Struktur immer, sonst wie beim einfachen Schreiben */
export function dbRawNeedsConfirm(check: { kind: DbRawKind, hasWhere: boolean }, rows: number): boolean {
  return check.kind === 'ddl' || !check.hasWhere || rows >= DB_WRITE.confirmFrom
}

/** Speicher-Engines mit Transaktionen: nur dort ist ein Probelauf (ausführen, dann ROLLBACK) folgenlos */
export function isTransactionalEngine(engine: string | null | undefined): boolean {
  return /^(innodb|xtradb|rocksdb|ndb|ndbcluster|tokudb)$/i.test(String(engine ?? ''))
}

/* ---------- Verbindungen ---------- */

/** Schlüssel einer Verbindung (steht in ?c= und im Protokoll): klein, Ziffern, Bindestrich, höchstens 32 Zeichen */
export const DB_CONNECTION_KEY = /^[a-z0-9][a-z0-9-]{0,31}$/
/** Höchstens so viele weitere Verbindungen neben dem Portal */
export const DB_MAX_CONNECTIONS = 10

/** Freier Schlüssel aus dem Namen einer Verbindung („Arma 3 Test“ → arma-3-test, belegt → arma-3-test-2) */
export function dbConnectionKeyFor(label: string, taken: Iterable<string>): string {
  // Teile statt Ersetzen mit -+$ am Ende: bleibt linear, auch bei sehr vielen Bindestrichen (CodeQL)
  const parts = label.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[\u0300-\u036F]/g, '')
    .split(/[^a-z0-9]+/).filter(Boolean)
  let base = parts.join('-').slice(0, 24)
  while (base.endsWith('-')) base = base.slice(0, -1)
  base ||= 'db'
  const used = new Set([...taken, 'portal'])
  if (!used.has(base)) return base
  for (let i = 2; ; i++) {
    const key = `${base}-${i}`
    if (!used.has(key)) return key
  }
}

/** EXPLAIN vor eine SELECT-Abfrage setzen (Knopf „Erklären“) */
export function explainSql(sql: string): string {
  return `EXPLAIN ${sql}`
}

/* ---------- Datagrid ---------- */

export type DbFilterOp = 'contains' | 'eq' | 'ne' | 'gt' | 'lt' | 'null' | 'notnull'
export const DB_FILTER_OPS: readonly { op: DbFilterOp, label: string, needsValue: boolean }[] = [
  { op: 'contains', label: 'enthält', needsValue: true },
  { op: 'eq', label: '=', needsValue: true },
  { op: 'ne', label: '≠', needsValue: true },
  { op: 'gt', label: '>', needsValue: true },
  { op: 'lt', label: '<', needsValue: true },
  { op: 'null', label: 'ist leer', needsValue: false },
  { op: 'notnull', label: 'ist nicht leer', needsValue: false },
]

export interface DbFilter {
  column: string
  op: DbFilterOp
  value?: string
}

/** Filter aus der Adresse: „spalte:op:wert“, mehrere durch „|“ getrennt; Unbekanntes fällt weg */
export function parseDbFilters(raw: unknown): DbFilter[] {
  if (typeof raw !== 'string' || !raw) return []
  return raw.split('|').slice(0, 10).flatMap((part) => {
    const a = part.indexOf(':')
    const b = a < 0 ? -1 : part.indexOf(':', a + 1)
    if (a <= 0) return []
    const column = part.slice(0, a)
    const op = (b < 0 ? part.slice(a + 1) : part.slice(a + 1, b)) as DbFilterOp
    if (!DB_FILTER_OPS.some(o => o.op === op)) return []
    const value = b < 0 ? undefined : part.slice(b + 1).slice(0, 200)
    const def = DB_FILTER_OPS.find(o => o.op === op)!
    if (def.needsValue && value === undefined) return []
    return [{ column, op, ...(def.needsValue ? { value } : {}) }]
  })
}

export function formatDbFilters(filters: readonly DbFilter[]): string {
  return filters.map(f => (f.value === undefined ? `${f.column}:${f.op}` : `${f.column}:${f.op}:${f.value}`)).join('|')
}

/** Welche Spalte einer verknüpften Tabelle als Name dient (Rang statt rank_id) */
const LABEL_COLUMNS = ['callsign', 'name', 'title', 'label', 'slug', 'key', 'repo', 'username', 'nickname'] as const
export function dbLabelColumn(columns: readonly string[]): string | null {
  const set = new Set(columns.map(c => c.toLowerCase()))
  return LABEL_COLUMNS.find(c => set.has(c)) ?? null
}

/* ---------- Werte ---------- */

export type DbCell = string | number | boolean | null

/** CSV mit Semikolon (Excel in Deutsch), Werte in Anführungszeichen bei Bedarf */
export function dbToCsv(columns: readonly string[], rows: readonly (readonly DbCell[])[]): string {
  const esc = (v: DbCell) => {
    if (v === null) return ''
    const s = String(v)
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [columns.map(c => esc(c)).join(';'), ...rows.map(r => r.map(esc).join(';'))].join('\r\n')
}

/** JSON-Export: Zeilen als Objekte */
export function dbToJson(columns: readonly string[], rows: readonly (readonly DbCell[])[]): string {
  return JSON.stringify(rows.map(r => Object.fromEntries(columns.map((c, i) => [c, r[i] ?? null]))), null, 2)
}

/* ---------- Protokoll ---------- */

export const DB_LOG_KINDS = ['read', 'browse', 'bundle', 'explain', 'dryrun', 'write', 'ddl', 'undo', 'refused', 'blocked', 'error'] as const
export type DbLogKind = (typeof DB_LOG_KINDS)[number]
export const DB_LOG_LABEL: Record<DbLogKind, string> = {
  read: 'Lesen',
  browse: 'Datagrid',
  bundle: 'Datensatz',
  dryrun: 'Probelauf',
  write: 'Geändert',
  ddl: 'Struktur',
  undo: 'Rückgängig',
  explain: 'Erklären',
  refused: 'Abgelehnt',
  blocked: 'Gesperrt',
  error: 'Fehler',
}

/* ---------- Datensatz ---------- */

/** Vorlagen für „alles zu …“: Wurzeltabelle und wie man sie findet */
/**
 * Im Datensatz eine Ebene tiefer gehen: sonst nur bei ON DELETE CASCADE (die Zeile gehört der Wurzel). Zusätzlich
 * Tabellen, die fachlich zur Wurzel gehören, aber beim Löschen nur entkoppelt werden (operation = AAR einer Mission).
 */
export const DB_BUNDLE_EXPAND: Readonly<Record<string, readonly string[]>> = { mission: ['operation'] }

export const DB_BUNDLE_PRESETS = [
  { table: 'member', label: 'Mitglied', hint: 'Rufname oder ID' },
  { table: 'mission', label: 'Mission', hint: 'Titel oder ID' },
] as const
