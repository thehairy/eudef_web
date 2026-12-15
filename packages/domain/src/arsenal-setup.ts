/**
 * Arsenal › „Tabellen einrichten“: aus dem Ist-Stand der Arma-DB (information_schema) die nötigen SQL-Anweisungen,
 * damit Waffenklassen-Tabellen, Spieler-Items und Nutzertabelle zum Plan passen. Lässt sich gefahrlos wiederholen:
 * Was schon passt, erzeugt keine Anweisung. Was Daten verlieren würde (Duplikate, zu lange Werte), wird übersprungen
 * und als Hinweis gemeldet. Die Ausführung (eine Anweisung nach der anderen) steckt im Server.
 */
import { ARSENAL_CLASSES, ARSENAL_SP_PLAYER, ARSENAL_STAGE_NAMES, arsenalTable, arsenalUserTable } from './arsenal.ts'
import { ARSENAL_CUSTOM_RANK_COLUMN, ARSENAL_CUSTOM_RANK_OLD_COLUMN, ARSENAL_LIST_KINDS, ARSENAL_LISTS, type ArsenalListKind, arsenalListTable, type ArsenalStructure } from './arsenal-lists.ts'

export interface ArmaColumnInfo {
  name: string
  /** information_schema DATA_TYPE, klein: varchar, text, enum, tinyint … */
  dataType: string
  /** z. B. enum('Kein','Gefreiter') */
  columnType: string
  nullable: boolean
}

export interface ArmaTableInfo {
  columns: ArmaColumnInfo[]
  /** Spalten mit eigenem UNIQUE-Index (nur einspaltige) */
  unique: string[]
  /** Klassenname bzw. SteamID (neue Tabellen: Schlüsselspalten zusammen): Anzahl doppelter Werte (nicht NULL) */
  duplicates: number
  /** Klassenname bzw. SteamID: längster Wert in Zeichen */
  maxLength: number
  /** Alle UNIQUE-Indizes mit ihren Spalten in Reihenfolge (auch mehrspaltige) */
  uniqueKeys?: string[][]
  /** Neue Tabellen: längster Wert je Schlüsselspalte */
  maxLengths?: Record<string, number>
}

/** Ist-Stand je Tabellenname; fehlende Tabellen fehlen in der Map */
export type ArmaSchemaInfo = ReadonlyMap<string, ArmaTableInfo>

export interface ArmaSetupStep {
  table: string
  sql: string
  /** Für Menschen: was und warum */
  why: string
}

export interface ArmaSetupPlan {
  steps: ArmaSetupStep[]
  /** Übersprungen, mit Grund (z. B. Duplikate vor dem Import) */
  notes: string[]
  /** Nutzertabelle bereit für den Rang-Abgleich (SteamID, Rang, Rang_Zahl, Spieler-Items) */
  syncReady: boolean
  /** v1: alle Waffenklassen-Tabellen haben Klassenname und Stufe; v2: die drei Tabellen haben ihre Schlüsselspalten */
  classesReady: boolean
}

const q = (id: string) => `\`${id.replaceAll('`', '``')}\``
/**
 * Wer hat wann angelegt und geändert (BUG-21, thehairy 15.12.2026: bleibt Pflicht). Neue Tabellen bekommen die vier
 * Spalten, „Tabellen einrichten“ ergänzt fehlende. Das Portal schreibt created_by/updated_by (Rufname, beim Abgleich
 * „Portal“), die Zeiten setzt die Datenbank (DEFAULT / ON UPDATE CURRENT_TIMESTAMP).
 */
const ADMIN_COLS = [
  ['created_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP'],
  ['updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'],
  ['created_by', 'VARCHAR(255) NULL'],
  ['updated_by', 'VARCHAR(255) NULL'],
] as const
export const ARMA_STAMP_COLUMNS = ADMIN_COLS.map(([c]) => c)
const STAMP = new Set<string>(ARMA_STAMP_COLUMNS)
/** Spalte für angelegt/geändert (von, am)? */
export const isArmaStampColumn = (name: string) => STAMP.has(name)
/**
 * NocoDB-Reste (Entscheidung thehairy 15.12.2026: werden nicht gebraucht und ab sofort ignoriert): nc_order,
 * __nc_deleted und die *_backup_*-Spalten, die NocoDB beim Ändern eines Spaltentyps anlegt. Neue Tabellen bekommen
 * sie nicht, „Tabellen einrichten“ ergänzt sie nicht, vorhandene bleiben unangetastet; das Portal liest, schreibt und
 * kopiert sie nicht und zeigt sie nicht als Zusatzspalten.
 */
export const ARMA_NOCODB_COLUMNS = ['nc_order', '__nc_deleted'] as const
const NOCODB = new Set<string>(ARMA_NOCODB_COLUMNS)
export const isNocoDbColumn = (name: string) => NOCODB.has(name) || /_backup_/i.test(name)
const TABLE_OPTS = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'

const CLASS_COLS = [
  ['Bezeichnung', 'TEXT NULL'],
  ['Klassenname', 'VARCHAR(255) NULL'],
  ['Stufe', 'TINYINT UNSIGNED NOT NULL DEFAULT 0'],
] as const

const PLAYER_COLS = [
  ['SteamID', 'VARCHAR(32) NOT NULL'],
  ['Spieler', 'VARCHAR(255) NULL'],
  ['Bezeichnung', 'TEXT NULL'],
  ['Klassenname', 'VARCHAR(255) NOT NULL'],
  ['Alle', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['Nur_Waffenklassen', 'TEXT NULL'],
  ['Ausser_Waffenklassen', 'TEXT NULL'],
  ['Immer_erlaubt', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['Gueltig_bis', 'DATETIME NULL'],
  ['Herkunft', 'VARCHAR(64) NOT NULL DEFAULT \'\''],
  ['Portal_Ref', 'VARCHAR(64) NULL'],
] as const

const USER_COLS = [
  ['SteamID', 'VARCHAR(32) NULL'],
  ['Name', 'TEXT NULL'],
  ['Rang', 'VARCHAR(16) NULL'],
  ['Rang_Zahl', 'TINYINT UNSIGNED NOT NULL DEFAULT 0'],
  ['Letzter_Login', 'DATETIME NULL'],
  ['Erstellt_von', 'TEXT NULL'],
] as const

const TEXTISH = new Set(['text', 'tinytext', 'mediumtext', 'longtext', 'char', 'varchar'])

function createTable(name: string, cols: readonly (readonly [string, string])[], extra: string[]): string {
  const lines = [
    `${q('id')} INT UNSIGNED NOT NULL AUTO_INCREMENT`,
    ...ADMIN_COLS.map(([c, t]) => `${q(c)} ${t}`),
    ...cols.map(([c, t]) => `${q(c)} ${t}`),
    `PRIMARY KEY (${q('id')})`,
    ...extra,
  ]
  return `CREATE TABLE ${q(name)} (\n  ${lines.join(',\n  ')}\n) ${TABLE_OPTS}`
}

const colOf = (t: ArmaTableInfo, name: string) => t.columns.find(c => c.name === name)

/** Rang_Zahl_Custom als Haken; so legt „Tabellen einrichten“ ihn an */
export const ARSENAL_CUSTOM_RANK_DEF = 'TINYINT(1) NOT NULL DEFAULT 0'
const INTEGER_TYPES = new Set(['tinyint', 'smallint', 'mediumint', 'int', 'integer', 'bigint'])

/**
 * Wie steht Rang_Zahl_Custom in der Nutzertabelle? `flag` = Haken (TINYINT(1), auch BOOLEAN), `number` = alte Zahl
 * 0–20 (Stand 14.12.2026), `text` = von Hand als Text angelegt (z. B. „X“), `other` = sonst etwas, null = fehlt.
 * MySQL 8 und MariaDB zeigen die Breite bei tinyint(1) weiter an, sonst nicht immer.
 */
export function arsenalCustomKind(col: Pick<ArmaColumnInfo, 'dataType' | 'columnType'> | undefined): 'flag' | 'number' | 'text' | 'other' | null {
  if (!col) return null
  if (col.columnType.startsWith('tinyint(1)') || col.dataType === 'boolean' || col.dataType === 'bool') return 'flag'
  if (INTEGER_TYPES.has(col.dataType)) return 'number'
  if (TEXTISH.has(col.dataType)) return 'text'
  return 'other'
}

/**
 * Rang_Zahl_Custom zum Haken machen (v2). Alte Zahlen- oder Textspalte: erst umbenennen, Haken anlegen, Werte
 * übernehmen (Zahl → Rang_Zahl + Haken, Text wie „X“ → Haken), alte Spalte löschen. Jeder Schritt lässt sich nach
 * einem Fehler wiederholen, weil die alten Werte bis zum letzten Schritt in der umbenannten Spalte stehen.
 */
function customRankSteps(users: string, info: ArmaTableInfo, steps: ArmaSetupStep[], notes: string[]) {
  const C = ARSENAL_CUSTOM_RANK_COLUMN
  const OLD = ARSENAL_CUSTOM_RANK_OLD_COLUMN
  const cur = colOf(info, C)
  let old = colOf(info, OLD)
  const kind = arsenalCustomKind(cur)
  if (kind === 'other' || (cur && kind !== 'flag' && old)) {
    notes.push(`${users}: ${C} (${cur!.columnType})${old ? ` und ${OLD}` : ''} lassen sich nicht automatisch zum Haken machen, bitte von Hand prüfen.`)
    return
  }
  if (cur && kind !== 'flag') {
    steps.push({ table: users, sql: `ALTER TABLE ${q(users)} RENAME COLUMN ${q(C)} TO ${q(OLD)}`, why: `${C} war ${kind === 'number' ? 'eine Zahl' : 'Text'}: kurz umbenennen, die Werte werden gleich übernommen` })
    old = cur
  }
  if (kind !== 'flag') {
    steps.push({ table: users, sql: `ALTER TABLE ${q(users)} ADD COLUMN ${q(C)} ${ARSENAL_CUSTOM_RANK_DEF}`, why: `${C} als Haken: gesetzt = Rang_Zahl von Hand, der Abgleich lässt sie stehen` })
  }
  else if (cur!.nullable) {
    steps.push({ table: users, sql: `UPDATE ${q(users)} SET ${q(C)} = 0 WHERE ${q(C)} IS NULL`, why: `${C}: leer heißt kein Haken` })
    steps.push({ table: users, sql: `ALTER TABLE ${q(users)} MODIFY COLUMN ${q(C)} ${ARSENAL_CUSTOM_RANK_DEF}`, why: `${C} immer 0 oder 1` })
  }
  if (!old) return
  if (arsenalCustomKind(old) === 'number') {
    steps.push({ table: users, sql: `UPDATE ${q(users)} SET ${q('Rang_Zahl')} = ${q(OLD)}, ${q(C)} = 1 WHERE ${q(OLD)} IS NOT NULL`, why: `Gesetzte Custom-Zahlen stehen jetzt in Rang_Zahl (die liest das Script), mit Haken ${C}` })
  }
  else {
    steps.push({ table: users, sql: `UPDATE ${q(users)} SET ${q(C)} = 1 WHERE ${q(OLD)} IS NOT NULL AND TRIM(${q(OLD)}) NOT IN ('', '0')`, why: `Zeilen mit Eintrag (z. B. „X“) bekommen den Haken ${C}` })
  }
  steps.push({ table: users, sql: `ALTER TABLE ${q(users)} DROP COLUMN ${q(OLD)}`, why: `${OLD} ist übernommen und entfällt` })
}

/** Fehlende Spalten anhängen (angelegt/geändert, Fachspalten; keine NocoDB-Reste) */
function addMissing(table: string, info: ArmaTableInfo, cols: readonly (readonly [string, string])[], steps: ArmaSetupStep[], skip: ReadonlySet<string> = new Set()) {
  for (const [c, t] of [...ADMIN_COLS, ...cols]) {
    if (skip.has(c) || colOf(info, c)) continue
    steps.push({ table, sql: `ALTER TABLE ${q(table)} ADD COLUMN ${q(c)} ${t}`, why: `Spalte ${c} fehlt` })
  }
}

/** Rang-ENUM (Kein … Stabskorporal) der alten DMR-Tabelle als Zahl 0–7 */
function stageFromRankEnum(table: string): string {
  const cases = ARSENAL_STAGE_NAMES.map((n, i) => `WHEN '${n}' THEN ${i}`).join(' ')
  return `UPDATE ${q(table)} SET ${q('Stufe')} = CASE ${q('Rang')} ${cases} ELSE 0 END`
}

interface ListSpec {
  cols: readonly (readonly [string, string])[]
  /** Schlüsselspalten als VARCHAR(n): Länge */
  keyLengths: Readonly<Record<string, number>>
  unique: { name: string, cols: readonly string[] }
  extra: readonly string[]
  why: string
}

const LIST_SPECS: Record<ArsenalListKind, ListSpec> = {
  weapons: {
    cols: [['Klasse', 'VARCHAR(64) NOT NULL DEFAULT \'\''], ['Waffe', 'VARCHAR(255) NOT NULL DEFAULT \'\''], ['Beschreibung', 'TEXT NULL'], ['Stufe', 'TINYINT UNSIGNED NOT NULL DEFAULT 0']],
    keyLengths: { Klasse: 64, Waffe: 255 },
    unique: { name: 'uq_klasse_waffe', cols: ['Klasse', 'Waffe'] },
    extra: [],
    why: 'Waffenklassen anlegen (Klasse, Waffe, Beschreibung, Stufe)',
  },
  items: {
    cols: [['Klasse', 'VARCHAR(64) NOT NULL DEFAULT \'\''], ['Item', 'VARCHAR(255) NOT NULL DEFAULT \'\''], ['Beschreibung', 'TEXT NULL']],
    keyLengths: { Klasse: 64, Item: 255 },
    unique: { name: 'uq_klasse_item', cols: ['Klasse', 'Item'] },
    extra: [],
    why: 'Itemklassen anlegen (Klasse, Item, Beschreibung)',
  },
  loadouts: {
    cols: [['Typ', 'VARCHAR(64) NOT NULL DEFAULT \'\''], ['Item_ID', 'VARCHAR(255) NOT NULL DEFAULT \'\''], ['Beschreibung', 'TEXT NULL'], ['Zuordnung', 'TEXT NULL']],
    keyLengths: { Typ: 64, Item_ID: 255 },
    unique: { name: 'uq_item_id', cols: ['Item_ID'] },
    extra: [`KEY ${q('idx_typ')} (${q('Typ')})`],
    why: 'Arsenal anlegen (Typ, Item_ID, Beschreibung, Zuordnung)',
  },
}

/** Spalten, über die „Tabellen einrichten“ Duplikate und Längen prüft (null = keine) */
export function armaKeyColumns(prefix: string, table: string): string[] | null {
  if (table === arsenalUserTable(prefix)) return ['SteamID']
  if (table === arsenalTable(prefix, 'Spieler')) return null
  for (const kind of ARSENAL_LIST_KINDS) if (table === arsenalListTable(prefix, kind)) return [...LIST_SPECS[kind].unique.cols]
  return ['Klassenname']
}

/** Tabellen, die „Tabellen einrichten“ ansieht (beide Strukturen, damit die Umstellung den Ist-Stand kennt) */
export const armaManagedTables = (prefix: string) => [
  ...ARSENAL_CLASSES.map(c => arsenalTable(prefix, c.key)),
  ...ARSENAL_LIST_KINDS.map(k => arsenalListTable(prefix, k)),
  arsenalTable(prefix, 'Spieler'),
  arsenalUserTable(prefix),
]

const sameCols = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((c, i) => c.toLowerCase() === b[i]!.toLowerCase())

/** v2: drei Tabellen anlegen bzw. ergänzen (z. B. wenn sie schon von Hand in NocoDB angelegt wurden) */
function listSteps(schema: ArmaSchemaInfo, prefix: string, steps: ArmaSetupStep[], notes: string[]): boolean {
  let ready = true
  for (const kind of ARSENAL_LIST_KINDS) {
    const spec = LIST_SPECS[kind]
    const table = arsenalListTable(prefix, kind)
    const info = schema.get(table)
    const uniqueSql = `UNIQUE KEY ${q(spec.unique.name)} (${spec.unique.cols.map(q).join(', ')})`
    if (!info) {
      steps.push({ table, sql: createTable(table, spec.cols, [uniqueSql, ...spec.extra]), why: spec.why })
      continue
    }
    let keysOk = true
    for (const [col, len] of Object.entries(spec.keyLengths)) {
      const c = colOf(info, col)
      if (!c || c.columnType === `varchar(${len})`) continue
      const longest = info.maxLengths?.[col] ?? 0
      if (TEXTISH.has(c.dataType) && longest <= len) {
        steps.push({ table, sql: `ALTER TABLE ${q(table)} MODIFY COLUMN ${q(col)} VARCHAR(${len}) ${c.nullable ? 'NULL' : 'NOT NULL'}`, why: `${col} ${c.columnType} → VARCHAR(${len}), damit sie eindeutig sein kann` })
      }
      else {
        notes.push(`${table}: ${col} (${c.columnType}) bleibt, Werte bis ${longest} Zeichen passen nicht in VARCHAR(${len}).`)
        keysOk = false
        ready = false
      }
    }
    const keysThere = spec.unique.cols.every(c => colOf(info, c))
    addMissing(table, info, spec.cols, steps)
    if (keysOk && !keysThere) notes.push(`${table}: Die Eindeutigkeit (${spec.unique.cols.join(' + ')}) kommt beim nächsten „Tabellen einrichten“, wenn die Spalten da sind.`)
    else if (keysOk && !(info.uniqueKeys ?? info.unique.map(c => [c])).some(k => sameCols(k, spec.unique.cols))) {
      if (info.duplicates === 0) steps.push({ table, sql: `ALTER TABLE ${q(table)} ADD ${uniqueSql}`, why: `${spec.unique.cols.join(' + ')} eindeutig` })
      else notes.push(`${table}: ${info.duplicates} doppelte Einträge (${spec.unique.cols.join(' + ')}); die Eindeutigkeit kommt, sobald sie bereinigt sind.`)
    }
  }
  return ready
}

export function armaSetupPlan(schema: ArmaSchemaInfo, prefix: string, structure: ArsenalStructure = 'v1'): ArmaSetupPlan {
  const steps: ArmaSetupStep[] = []
  const notes: string[] = []
  let classesReady = true

  if (structure === 'v2') classesReady = listSteps(schema, prefix, steps, notes)
  for (const cls of structure === 'v2' ? [] : ARSENAL_CLASSES) {
    const table = arsenalTable(prefix, cls.key)
    const info = schema.get(table)
    if (!info) {
      steps.push({ table, sql: createTable(table, CLASS_COLS, [`UNIQUE KEY ${q('uq_klassenname')} (${q('Klassenname')})`]), why: `Waffenklasse ${cls.label} anlegen` })
      continue
    }
    const kn = colOf(info, 'Klassenname')
    if (!kn) steps.push({ table, sql: `ALTER TABLE ${q(table)} ADD COLUMN ${q('Klassenname')} VARCHAR(255) NULL`, why: 'Spalte Klassenname fehlt' })
    else if (kn.dataType !== 'varchar' || kn.columnType !== 'varchar(255)') {
      if (TEXTISH.has(kn.dataType) && info.maxLength <= 255) {
        steps.push({ table, sql: `ALTER TABLE ${q(table)} MODIFY COLUMN ${q('Klassenname')} VARCHAR(255) NULL`, why: `Klassenname ${kn.columnType} → VARCHAR(255), damit er eindeutig sein kann` })
      }
      else {
        notes.push(`${table}: Klassenname (${kn.columnType}) bleibt, Werte bis ${info.maxLength} Zeichen passen nicht in VARCHAR(255).`)
        classesReady = false
      }
    }
    const rang = colOf(info, 'Rang')
    addMissing(table, info, CLASS_COLS, steps, new Set(['Klassenname']))
    if (!colOf(info, 'Stufe') && rang?.dataType === 'enum') {
      steps.push({ table, sql: stageFromRankEnum(table), why: 'Stufe aus der alten Spalte Rang übernehmen (Kein = 0 … Stabskorporal = 7)' })
      steps.push({ table, sql: `ALTER TABLE ${q(table)} DROP COLUMN ${q('Rang')}`, why: 'Alte Spalte Rang (ENUM) entfällt, ersetzt durch Stufe' })
    }
    if (!info.unique.includes('Klassenname')) {
      if (info.duplicates === 0) steps.push({ table, sql: `ALTER TABLE ${q(table)} ADD UNIQUE KEY ${q('uq_klassenname')} (${q('Klassenname')})`, why: 'Klassenname je Tabelle eindeutig' })
      else notes.push(`${table}: ${info.duplicates} doppelte Klassennamen; die Eindeutigkeit kommt nach dem Import.`)
    }
  }

  const players = arsenalTable(prefix, 'Spieler')
  const pInfo = schema.get(players)
  if (!pInfo) steps.push({ table: players, sql: createTable(players, PLAYER_COLS, [`KEY ${q('idx_steamid')} (${q('SteamID')})`]), why: 'Spieler-Items anlegen' })
  else addMissing(players, pInfo, PLAYER_COLS, steps)

  const users = arsenalUserTable(prefix)
  const uInfo = schema.get(users)
  let syncReady = true
  const customRank = [ARSENAL_CUSTOM_RANK_COLUMN, ARSENAL_CUSTOM_RANK_DEF] as const
  if (!uInfo) {
    steps.push({ table: users, sql: createTable(users, structure === 'v2' ? [...USER_COLS, customRank] : USER_COLS, [`UNIQUE KEY ${q('uq_steamid')} (${q('SteamID')})`]), why: 'Nutzertabelle fehlt, wird angelegt' })
    steps.push({ table: users, sql: `INSERT INTO ${q(users)} (${q('SteamID')}, ${q('Name')}, ${q('Rang_Zahl')}, ${q('Erstellt_von')}) VALUES ('${ARSENAL_SP_PLAYER}', 'Einzelspieler', 7, 'Portal')`, why: `Zeile ${ARSENAL_SP_PLAYER} mit Rang_Zahl 7` })
  }
  else {
    const sid = colOf(uInfo, 'SteamID')
    if (!sid) {
      steps.push({ table: users, sql: `ALTER TABLE ${q(users)} ADD COLUMN ${q('SteamID')} VARCHAR(32) NULL`, why: 'Spalte SteamID fehlt' })
    }
    else if (sid.columnType !== 'varchar(32)') {
      if (TEXTISH.has(sid.dataType) && uInfo.maxLength <= 32) {
        steps.push({ table: users, sql: `ALTER TABLE ${q(users)} MODIFY COLUMN ${q('SteamID')} VARCHAR(32) NULL`, why: `SteamID ${sid.columnType} → VARCHAR(32): bleibt Text (führende Nullen bleiben), kann aber eindeutig sein` })
      }
      else {
        notes.push(`${users}: SteamID (${sid.columnType}) bleibt, Werte bis ${uInfo.maxLength} Zeichen passen nicht in VARCHAR(32).`)
        syncReady = false
      }
    }
    if (!uInfo.unique.includes('SteamID')) {
      if (uInfo.duplicates === 0) steps.push({ table: users, sql: `ALTER TABLE ${q(users)} ADD UNIQUE KEY ${q('uq_steamid')} (${q('SteamID')})`, why: 'SteamID eindeutig (das Script legt neue Zeilen dann mit INSERT IGNORE an)' })
      else notes.push(`${users}: ${uInfo.duplicates} doppelte SteamIDs, bitte erst bereinigen; der Abgleich aktualisiert dann alle Zeilen der SteamID.`)
    }
    const rang = colOf(uInfo, 'Rang')
    if (!rang) steps.push({ table: users, sql: `ALTER TABLE ${q(users)} ADD COLUMN ${q('Rang')} VARCHAR(16) NULL`, why: 'Spalte Rang für das Rangkürzel' })
    else if (rang.columnType !== 'varchar(16)') steps.push({ table: users, sql: `ALTER TABLE ${q(users)} MODIFY COLUMN ${q('Rang')} VARCHAR(16) NULL`, why: `Rang ${rang.columnType} → VARCHAR(16) mit dem Rangkürzel aus dem Portal` })
    if (!colOf(uInfo, 'Rang_Zahl')) {
      steps.push({ table: users, sql: `ALTER TABLE ${q(users)} ADD COLUMN ${q('Rang_Zahl')} TINYINT UNSIGNED NOT NULL DEFAULT 0`, why: 'Rang_Zahl 0–20, liest das Arsenal-Script' })
      steps.push({ table: users, sql: `UPDATE ${q(users)} SET ${q('Rang_Zahl')} = 7 WHERE ${q('SteamID')} = '${ARSENAL_SP_PLAYER}'`, why: `${ARSENAL_SP_PLAYER} (Editor, Einzelspieler) bekommt Rang_Zahl 7 wie heute` })
    }
    if (structure === 'v2') customRankSteps(users, uInfo, steps, notes)
  }

  // Bereit, wenn nach den Anweisungen alles passt: hier nur, ob etwas Nötiges übersprungen wurde
  return { steps, notes, syncReady, classesReady }
}

/** v2: Sind die drei Tabellen mit ihren Schlüsselspalten da (Lesen und Schreiben im Adminpanel möglich)? */
export function armaListsReady(schema: ArmaSchemaInfo, prefix: string): boolean {
  return ARSENAL_LIST_KINDS.every((kind) => {
    const info = schema.get(arsenalListTable(prefix, kind))
    const { group, name } = ARSENAL_LISTS[kind]
    return !!info && !!colOf(info, group) && !!colOf(info, name)
  })
}

/** Nach dem Einrichten: Kann der Abgleich laufen (Spalten da und passend)? */
export function armaSyncReady(schema: ArmaSchemaInfo, prefix: string): boolean {
  const users = schema.get(arsenalUserTable(prefix))
  const players = schema.get(arsenalTable(prefix, 'Spieler'))
  if (!users || !players) return false
  const has = (t: ArmaTableInfo, c: string) => t.columns.some(x => x.name === c)
  return has(users, 'SteamID') && has(users, 'Rang') && has(users, 'Rang_Zahl') && has(players, 'SteamID')
}
