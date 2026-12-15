import { describe, expect, it } from 'vitest'
import { ARSENAL_DEFAULTS, arsenalSettingsFrom } from '../src/arsenal.ts'
import {
  arsenalListTable, compareLegacy, isArsenalName, isArsenalListKind, legacyClassOf, legacyCopySql, legacyTables, rowsFromPaste,
} from '../src/arsenal-lists.ts'
import { armaKeyColumns, armaListsReady, armaManagedTables, armaSetupPlan, type ArmaTableInfo, arsenalCustomKind } from '../src/arsenal-setup.ts'

const col = (name: string, columnType = 'varchar(255)', nullable = true) => ({ name, dataType: columnType.replace(/[ (].*$/, ''), columnType, nullable })
const ADMIN = ['id', 'created_at', 'updated_at', 'created_by', 'updated_by', 'nc_order', '__nc_deleted'].map(c => col(c, 'int'))
const table = (cols: ReturnType<typeof col>[], extra: Partial<ArmaTableInfo> = {}): ArmaTableInfo => ({ columns: [...ADMIN, ...cols], unique: [], duplicates: 0, maxLength: 0, ...extra })

describe('Arsenal › neue Struktur: Namen und Einstellung', () => {
  it('Tabellennamen mit Präfix', () => {
    expect(arsenalListTable('p_', 'weapons')).toBe('p_Waffenklassen')
    expect(arsenalListTable('p_', 'items')).toBe('p_Itemklassen')
    expect(arsenalListTable('p_', 'loadouts')).toBe('p_Arsenal')
    expect(isArsenalListKind('items')).toBe(true)
    expect(isArsenalListKind('Arsenal')).toBe(false)
  })
  it('Klassen- und Arsenal-Namen: Buchstaben, Ziffern, _', () => {
    expect(isArsenalName('MB_Alpha')).toBe(true)
    expect(isArsenalName('Items_DMR')).toBe(true)
    expect(isArsenalName('MB Alpha')).toBe(false)
    expect(isArsenalName('A,B')).toBe(false)
    expect(isArsenalName('')).toBe(false)
    expect(isArsenalName('x'.repeat(65))).toBe(false)
  })
  it('Struktur: Standard v1, nur v2 zählt als neu', () => {
    expect(ARSENAL_DEFAULTS.structure).toBe('v1')
    expect(arsenalSettingsFrom({}).structure).toBe('v1')
    expect(arsenalSettingsFrom({ structure: 'v2' }).structure).toBe('v2')
    expect(arsenalSettingsFrom({ structure: 'v3' }).structure).toBe('v1')
  })
  it('Allgemein wird Keine, sonst gleich', () => {
    expect(legacyClassOf('Allgemein')).toBe('Keine')
    expect(legacyClassOf('DMR')).toBe('DMR')
    expect(legacyTables('p_')).toHaveLength(10)
    expect(legacyTables('p_')[0]).toEqual({ key: 'Allgemein', klasse: 'Keine', table: 'p_Arsenal_Allgemein' })
  })
})

describe('Arsenal › Übernahme aus den alten Tabellen', () => {
  const all = new Set(['id', 'Klassenname', 'Bezeichnung', 'Stufe', 'created_at', 'updated_at', 'created_by', 'updated_by', 'nc_order', '__nc_deleted'])
  const target = new Set(['id', 'Klasse', 'Waffe', 'Beschreibung', 'Stufe', 'created_at', 'updated_at', 'created_by', 'updated_by', 'nc_order', '__nc_deleted'])

  it('Klassenname → Waffe, Bezeichnung → Beschreibung, angelegt/geändert bleiben, NocoDB-Reste nicht, erste Zeile gewinnt', () => {
    const sql = legacyCopySql('p_', 'Allgemein', all, target)!
    expect(sql).toContain('INSERT INTO `p_Waffenklassen` (`Klasse`, `Waffe`, `Beschreibung`, `Stufe`, `created_at`, `updated_at`, `created_by`, `updated_by`) ')
    expect(sql).toContain('SELECT \'Keine\', TRIM(`Klassenname`), `Bezeichnung`, `Stufe`, `created_at`, `updated_at`, `created_by`, `updated_by` FROM')
    expect(sql).not.toMatch(/nc_order|__nc_deleted/)
    expect(sql).toContain('FROM `p_Arsenal_Allgemein` WHERE `Klassenname` IS NOT NULL AND TRIM(`Klassenname`) <> \'\' ORDER BY `id`')
    expect(sql).toMatch(/ON DUPLICATE KEY UPDATE `p_Waffenklassen`\.`Klasse` = `p_Waffenklassen`\.`Klasse`$/)
  })
  it('nur Spalten, die beide Tabellen haben; ohne Klassenname nichts', () => {
    const sql = legacyCopySql('p_', 'DMR', new Set(['Klassenname']), target)!
    expect(sql).toContain('(`Klasse`, `Waffe`) SELECT \'DMR\', TRIM(`Klassenname`) FROM `p_Arsenal_DMR`')
    expect(sql).not.toContain('ORDER BY')
    expect(legacyCopySql('p_', 'DMR', new Set(['Bezeichnung']), target)).toBeNull()
  })
  it('Zählvergleich: getrimmt, Groß/Klein egal, leere Zeilen zählen nicht', () => {
    const c = compareLegacy(['muster_rifle', ' MUSTER_RIFLE ', 'probe_mg', null, '  ', 'neu_scope'], ['muster_rifle', 'Probe_MG'])
    expect(c).toEqual({ rows: 4, distinct: 3, target: 2, missing: ['neu_scope'] })
    expect(compareLegacy([], []).missing).toEqual([])
  })
})

describe('Arsenal › Tabellen einrichten, Struktur v2', () => {
  it('leere Datenbank: drei Tabellen, Spieler-Items, Nutzer mit Haken Rang_Zahl_Custom, keine alten Tabellen', () => {
    const plan = armaSetupPlan(new Map(), 'p_', 'v2')
    const tables = plan.steps.map(s => s.table)
    expect(tables).toContain('p_Waffenklassen')
    expect(tables).toContain('p_Itemklassen')
    expect(tables).toContain('p_Arsenal')
    expect(tables.some(t => t.startsWith('p_Arsenal_') && t !== 'p_Arsenal_Spieler')).toBe(false)
    const weapons = plan.steps.find(s => s.table === 'p_Waffenklassen')!.sql
    expect(weapons).toContain('`Klasse` VARCHAR(64) NOT NULL DEFAULT \'\'')
    expect(weapons).toContain('`Stufe` TINYINT UNSIGNED NOT NULL DEFAULT 0')
    expect(weapons).toContain('UNIQUE KEY `uq_klasse_waffe` (`Klasse`, `Waffe`)')
    expect(plan.steps.find(s => s.table === 'p_Itemklassen')!.sql).toContain('UNIQUE KEY `uq_klasse_item` (`Klasse`, `Item`)')
    const loadouts = plan.steps.find(s => s.table === 'p_Arsenal')!.sql
    expect(loadouts).toContain('UNIQUE KEY `uq_item_id` (`Item_ID`)')
    expect(loadouts).toContain('`Zuordnung` TEXT NULL')
    expect(plan.steps.find(s => s.table === 'p_Nutzer')!.sql).toContain('`Rang_Zahl_Custom` TINYINT(1) NOT NULL DEFAULT 0')
    expect(plan.classesReady).toBe(true)
  })
  it('v1 bleibt wie bisher: alte Tabellen, keine neuen, kein Rang_Zahl_Custom', () => {
    const plan = armaSetupPlan(new Map(), 'p_')
    expect(plan.steps.some(s => s.table === 'p_Arsenal_Standard')).toBe(true)
    expect(plan.steps.some(s => s.table === 'p_Waffenklassen')).toBe(false)
    expect(plan.steps.some(s => s.sql.includes('Rang_Zahl_Custom'))).toBe(false)
  })
  const USERS = [col('SteamID', 'varchar(32)'), col('Name', 'text'), col('Rang', 'varchar(16)'), col('Rang_Zahl', 'tinyint unsigned'), col('Letzter_Login', 'datetime'), col('Erstellt_von', 'text')]
  const userSteps = (...extra: ReturnType<typeof col>[]) =>
    armaSetupPlan(new Map([['p_Nutzer', table([...USERS, ...extra], { unique: ['SteamID'] })]]), 'p_', 'v2').steps.filter(s => s.table === 'p_Nutzer').map(s => s.sql)
  it('bestehende Nutzertabelle bekommt nur den Haken Rang_Zahl_Custom dazu', () => {
    expect(userSteps()).toEqual(['ALTER TABLE `p_Nutzer` ADD COLUMN `Rang_Zahl_Custom` TINYINT(1) NOT NULL DEFAULT 0'])
  })
  it('Haken schon da: nichts zu tun; leer erlaubt → 0 und NOT NULL', () => {
    expect(userSteps(col('Rang_Zahl_Custom', 'tinyint(1)', false))).toEqual([])
    expect(userSteps(col('Rang_Zahl_Custom', 'tinyint(1)', true))).toEqual([
      'UPDATE `p_Nutzer` SET `Rang_Zahl_Custom` = 0 WHERE `Rang_Zahl_Custom` IS NULL',
      'ALTER TABLE `p_Nutzer` MODIFY COLUMN `Rang_Zahl_Custom` TINYINT(1) NOT NULL DEFAULT 0',
    ])
  })
  it('alte Zahl 0–20: Wert nach Rang_Zahl, Haken setzen, alte Spalte weg (auch nach Abbruch fortsetzbar)', () => {
    const convert = [
      'UPDATE `p_Nutzer` SET `Rang_Zahl` = `Rang_Zahl_Custom_alt`, `Rang_Zahl_Custom` = 1 WHERE `Rang_Zahl_Custom_alt` IS NOT NULL',
      'ALTER TABLE `p_Nutzer` DROP COLUMN `Rang_Zahl_Custom_alt`',
    ]
    const add = 'ALTER TABLE `p_Nutzer` ADD COLUMN `Rang_Zahl_Custom` TINYINT(1) NOT NULL DEFAULT 0'
    expect(userSteps(col('Rang_Zahl_Custom', 'tinyint unsigned'))).toEqual(['ALTER TABLE `p_Nutzer` RENAME COLUMN `Rang_Zahl_Custom` TO `Rang_Zahl_Custom_alt`', add, ...convert])
    expect(userSteps(col('Rang_Zahl_Custom', 'tinyint(3) unsigned'))[0]).toContain('RENAME COLUMN')
    // Nach dem Umbenennen abgebrochen / nach dem Anlegen abgebrochen
    expect(userSteps(col('Rang_Zahl_Custom_alt', 'tinyint unsigned'))).toEqual([add, ...convert])
    expect(userSteps(col('Rang_Zahl_Custom_alt', 'tinyint unsigned'), col('Rang_Zahl_Custom', 'tinyint(1)', false))).toEqual(convert)
  })
  it('von Hand als Text angelegt (z. B. „X“): Eintrag → Haken, Rang_Zahl bleibt', () => {
    const sqls = userSteps(col('Rang_Zahl_Custom', 'varchar(1)'))
    expect(sqls[0]).toBe('ALTER TABLE `p_Nutzer` RENAME COLUMN `Rang_Zahl_Custom` TO `Rang_Zahl_Custom_alt`')
    expect(sqls[2]).toBe('UPDATE `p_Nutzer` SET `Rang_Zahl_Custom` = 1 WHERE `Rang_Zahl_Custom_alt` IS NOT NULL AND TRIM(`Rang_Zahl_Custom_alt`) NOT IN (\'\', \'0\')')
    expect(sqls.some(s => s.includes('SET `Rang_Zahl` ='))).toBe(false)
  })
  it('unbekannter Typ: kein Schritt, Hinweis', () => {
    const plan = armaSetupPlan(new Map([['p_Nutzer', table([...USERS, col('Rang_Zahl_Custom', 'datetime')], { unique: ['SteamID'] })]]), 'p_', 'v2')
    expect(plan.steps.filter(s => s.table === 'p_Nutzer')).toEqual([])
    expect(plan.notes.join(' ')).toContain('Rang_Zahl_Custom (datetime)')
  })
  it('Art der Spalte Rang_Zahl_Custom', () => {
    expect(arsenalCustomKind(col('x', 'tinyint(1)'))).toBe('flag')
    expect(arsenalCustomKind(col('x', 'tinyint(1) unsigned'))).toBe('flag')
    expect(arsenalCustomKind(col('x', 'tinyint unsigned'))).toBe('number')
    expect(arsenalCustomKind(col('x', 'tinyint(4)'))).toBe('number')
    expect(arsenalCustomKind(col('x', 'varchar(1)'))).toBe('text')
    expect(arsenalCustomKind(undefined)).toBeNull()
  })
  it('von Hand angelegte Tabelle (TEXT, ohne Schlüssel): umstellen, Schlüssel nur ohne Duplikate', () => {
    const nocodb = table([col('Klasse', 'text'), col('Waffe', 'text'), col('Beschreibung', 'text'), col('Stufe', 'tinyint unsigned')], { maxLengths: { Klasse: 10, Waffe: 40 } })
    const plan = armaSetupPlan(new Map([['p_Waffenklassen', nocodb]]), 'p_', 'v2')
    const sqls = plan.steps.filter(s => s.table === 'p_Waffenklassen').map(s => s.sql)
    expect(sqls).toEqual([
      'ALTER TABLE `p_Waffenklassen` MODIFY COLUMN `Klasse` VARCHAR(64) NULL',
      'ALTER TABLE `p_Waffenklassen` MODIFY COLUMN `Waffe` VARCHAR(255) NULL',
      'ALTER TABLE `p_Waffenklassen` ADD UNIQUE KEY `uq_klasse_waffe` (`Klasse`, `Waffe`)',
    ])
    const dup = armaSetupPlan(new Map([['p_Waffenklassen', { ...nocodb, duplicates: 3 }]]), 'p_', 'v2')
    expect(dup.steps.some(s => s.sql.includes('uq_klasse_waffe'))).toBe(false)
    expect(dup.notes.join(' ')).toContain('3 doppelte Einträge')
    const long = armaSetupPlan(new Map([['p_Waffenklassen', { ...nocodb, maxLengths: { Klasse: 80, Waffe: 40 } }]]), 'p_', 'v2')
    expect(long.classesReady).toBe(false)
    expect(long.steps.some(s => s.sql.includes('uq_klasse_waffe'))).toBe(false)
  })
  it('fertige Tabelle mit mehrspaltigem Schlüssel: nichts zu tun', () => {
    const ready = table([col('Klasse', 'varchar(64)'), col('Waffe', 'varchar(255)'), col('Beschreibung', 'text'), col('Stufe', 'tinyint unsigned')], { uniqueKeys: [['id'], ['Klasse', 'Waffe']] })
    const plan = armaSetupPlan(new Map([['p_Waffenklassen', ready]]), 'p_', 'v2')
    expect(plan.steps.filter(s => s.table === 'p_Waffenklassen')).toEqual([])
  })
  it('bereit erst mit allen drei Tabellen und ihren Schlüsselspalten', () => {
    const w = table([col('Klasse', 'varchar(64)'), col('Waffe')])
    const i = table([col('Klasse', 'varchar(64)'), col('Item')])
    const a = table([col('Typ', 'varchar(64)'), col('Item_ID')])
    expect(armaListsReady(new Map([['p_Waffenklassen', w], ['p_Itemklassen', i]]), 'p_')).toBe(false)
    expect(armaListsReady(new Map([['p_Waffenklassen', w], ['p_Itemklassen', i], ['p_Arsenal', a]]), 'p_')).toBe(true)
  })
  it('Schlüsselspalten je Tabelle und Liste der verwalteten Tabellen', () => {
    expect(armaKeyColumns('p_', 'p_Waffenklassen')).toEqual(['Klasse', 'Waffe'])
    expect(armaKeyColumns('p_', 'p_Arsenal')).toEqual(['Item_ID'])
    expect(armaKeyColumns('p_', 'p_Arsenal_DMR')).toEqual(['Klassenname'])
    expect(armaKeyColumns('p_', 'p_Arsenal_Spieler')).toBeNull()
    expect(armaKeyColumns('p_', 'p_Nutzer')).toEqual(['SteamID'])
    expect(armaManagedTables('p_')).toHaveLength(15)
  })
})

describe('Arsenal › Einfügen aus Sheets', () => {
  it('mit Tabulatoren: Name, Beschreibung, Stufe; Kopfzeile und Doppelte fallen weg', () => {
    expect(rowsFromPaste('Waffe\tBeschreibung\tStufe\nmuster_rifle\tMuster-Gewehr\t3\nmuster_scope\t\t9\nMUSTER_RIFLE\tdoppelt\t1\n\nprobe_mg\tMG')).toEqual([
      { name: 'muster_rifle', beschreibung: 'Muster-Gewehr', stufe: 3 },
      { name: 'muster_scope', beschreibung: null, stufe: null },
      { name: 'probe_mg', beschreibung: 'MG', stufe: null },
    ])
  })
  it('ohne Tabulatoren: Liste von Klassennamen, auch als SQF-Array', () => {
    expect(rowsFromPaste('muster_a, muster_b\nmuster_a').map(r => r.name)).toEqual(['muster_a', 'muster_b'])
    expect(rowsFromPaste('["muster_a","muster_c"]').map(r => r.name)).toEqual(['muster_a', 'muster_c'])
  })
})
