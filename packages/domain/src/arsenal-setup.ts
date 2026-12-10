/**
 * Arsenal › „Tabellen einrichten“: aus dem Ist-Stand der Arma-DB (information_schema) die nötigen SQL-Anweisungen,
 * damit Waffenklassen-Tabellen, Spieler-Items und Nutzertabelle zum Plan passen. Lässt sich gefahrlos wiederholen:
 * Was schon passt, erzeugt keine Anweisung. Was Daten verlieren würde (Duplikate, zu lange Werte), wird übersprungen
 * und als Hinweis gemeldet. Die Ausführung (eine Anweisung nach der anderen) steckt im Server.
 */
import { ARSENAL_CLASSES, ARSENAL_SP_PLAYER, ARSENAL_STAGE_NAMES, arsenalTable, arsenalUserTable } from './arsenal.ts'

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
  /** Klassenname bzw. SteamID: Anzahl doppelter Werte (nicht NULL) */
  duplicates: number
  /** Klassenname bzw. SteamID: längster Wert in Zeichen */
  maxLength: number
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
  /** Alle Waffenklassen-Tabellen haben Klassenname und Stufe */
  classesReady: boolean
}

const q = (id: string) => `\`${id.replaceAll('`', '``')}\``
const ADMIN_COLS = [
  ['created_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP'],
  ['updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'],
  ['created_by', 'VARCHAR(255) NULL'],
  ['updated_by', 'VARCHAR(255) NULL'],
  ['nc_order', 'DECIMAL(10,2) NULL'],
  ['__nc_deleted', 'TINYINT(1) NOT NULL DEFAULT 0'],
] as const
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

/** Fehlende Spalten anhängen (Verwaltungsspalten, Fachspalten) */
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

export function armaSetupPlan(schema: ArmaSchemaInfo, prefix: string): ArmaSetupPlan {
  const steps: ArmaSetupStep[] = []
  const notes: string[] = []
  let classesReady = true

  for (const cls of ARSENAL_CLASSES) {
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
  if (!uInfo) {
    steps.push({ table: users, sql: createTable(users, USER_COLS, [`UNIQUE KEY ${q('uq_steamid')} (${q('SteamID')})`]), why: 'Nutzertabelle fehlt, wird angelegt' })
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
  }

  // Bereit, wenn nach den Anweisungen alles passt: hier nur, ob etwas Nötiges übersprungen wurde
  return { steps, notes, syncReady, classesReady }
}

/** Nach dem Einrichten: Kann der Abgleich laufen (Spalten da und passend)? */
export function armaSyncReady(schema: ArmaSchemaInfo, prefix: string): boolean {
  const users = schema.get(arsenalUserTable(prefix))
  const players = schema.get(arsenalTable(prefix, 'Spieler'))
  if (!users || !players) return false
  const has = (t: ArmaTableInfo, c: string) => t.columns.some(x => x.name === c)
  return has(users, 'SteamID') && has(users, 'Rang') && has(users, 'Rang_Zahl') && has(players, 'SteamID')
}
