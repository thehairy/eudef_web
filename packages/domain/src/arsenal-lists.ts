/**
 * Arsenal, neue Struktur (Wunsch 14.12.2026): statt zehn Tabellen Arsenal_<Klasse> drei Tabellen in der Arma-DB.
 * - <Präfix>Waffenklassen: Klasse, Waffe, Beschreibung, Stufe (0–7); Klasse + Waffe eindeutig
 * - <Präfix>Itemklassen: Klasse, Item, Beschreibung; Klasse + Item eindeutig
 * - <Präfix>Arsenal (persönliche Arsenale): Typ, Item_ID (eindeutig), Beschreibung, Zuordnung (Arsenale kommagetrennt)
 * - Nutzertabelle: zusätzlich Rang_Zahl_Custom (Haken, seit 15.12.2026): gesetzt = Rang_Zahl von Hand, der Abgleich lässt
 *   Rang_Zahl dann stehen. Das Script liest nur Rang_Zahl.
 * Das Arsenal-Script passt das Portal nicht an (thehairy 14.12.2026): Es liest die neuen Tabellen, sobald sein
 * Verantwortlicher es umstellt. Hier nur Regeln ohne Datenbank: Tabellennamen, Namen, Übernahme aus den alten Tabellen.
 */
import { ARSENAL_CLASSES, type ArsenalClassKey, arsenalTable } from './arsenal.ts'
import { classnamesFromPaste } from './arsenal-import.ts'

/** v1 = zehn Tabellen Arsenal_<Klasse>, v2 = Waffenklassen, Itemklassen und Arsenal */
export const ARSENAL_STRUCTURES = ['v1', 'v2'] as const
export type ArsenalStructure = (typeof ARSENAL_STRUCTURES)[number]

/**
 * Die drei Tabellen: `group` = Spalte, nach der gruppiert und gefiltert wird (Klasse bzw. Typ), `name` = Klassenname im
 * Spiel. Für das Arsenal ist der Klassenname allein eindeutig, die Zuordnung sagt, in welchen Arsenalen er steckt.
 */
export const ARSENAL_LISTS = {
  weapons: { table: 'Waffenklassen', label: 'Waffenklassen', group: 'Klasse', name: 'Waffe' },
  items: { table: 'Itemklassen', label: 'Itemklassen', group: 'Klasse', name: 'Item' },
  loadouts: { table: 'Arsenal', label: 'Arsenale', group: 'Typ', name: 'Item_ID' },
} as const
export type ArsenalListKind = keyof typeof ARSENAL_LISTS
export const ARSENAL_LIST_KINDS = Object.keys(ARSENAL_LISTS) as [ArsenalListKind, ...ArsenalListKind[]]
export const isArsenalListKind = (v: unknown): v is ArsenalListKind => typeof v === 'string' && v in ARSENAL_LISTS

export const arsenalListTable = (prefix: string, kind: ArsenalListKind) => `${prefix}${ARSENAL_LISTS[kind].table}`

/**
 * Haken in der Nutzertabelle (Wunsch 15.12.2026, ersetzt die Zahl 0–20 vom 14.12.): 1 = Rang_Zahl steht von Hand,
 * der Abgleich ändert Rang_Zahl dieser Zeile nicht mehr (Rang schon). Das Arsenal-Script liest nur Rang_Zahl.
 */
export const ARSENAL_CUSTOM_RANK_COLUMN = 'Rang_Zahl_Custom'
/** Übergang: alte Zahlenspalte Rang_Zahl_Custom heißt beim Umwandeln kurz so, bis ihre Werte in Rang_Zahl stehen */
export const ARSENAL_CUSTOM_RANK_OLD_COLUMN = 'Rang_Zahl_Custom_alt'

/** Klasse, Typ und Arsenal-Name: Buchstaben, Ziffern und _ (wie die Ordner und Dateinamen im Script), höchstens 64 */
export const ARSENAL_NAME_MAX = 64
const NAME_RE = /^\w{1,64}$/
export const isArsenalName = (v: unknown): v is string => typeof v === 'string' && NAME_RE.test(v)

/** Klasse der alten Tabelle in der neuen Struktur (Allgemein → Keine, sonst gleich) */
export const legacyClassOf = (key: ArsenalClassKey): string => ARSENAL_CLASSES.find(c => c.key === key)?.pool ?? key

/** Alle zehn alten Tabellen mit Klasse in der neuen Tabelle */
export const legacyTables = (prefix: string) => ARSENAL_CLASSES.map(c => ({ key: c.key, klasse: c.pool, table: arsenalTable(prefix, c.key) }))

const q = (id: string) => `\`${id.replaceAll('`', '``')}\``
const lit = (v: string) => `'${v.replaceAll('\\', '\\\\').replaceAll('\'', '\'\'')}'`

/** Angelegt/geändert (von, am): nimmt die Übernahme mit, wenn beide Tabellen sie haben (NocoDB-Reste nicht) */
const CARRIED = ['created_at', 'updated_at', 'created_by', 'updated_by'] as const

/**
 * Übernahme einer alten Tabelle in die Waffenklassen: Klassenname → Waffe (getrimmt), Bezeichnung → Beschreibung, Stufe
 * und angelegt/geändert (von, am) bleiben. Zeilen ohne Klassenname fallen weg. Doppelte (auch in Groß/Klein) zählen einmal, die
 * erste Zeile (kleinste id) gewinnt; was schon in den Waffenklassen steht, bleibt unverändert. Lässt sich wiederholen.
 */
export function legacyCopySql(prefix: string, key: ArsenalClassKey, oldColumns: ReadonlySet<string>, newColumns: ReadonlySet<string>): string | null {
  if (!oldColumns.has('Klassenname')) return null
  const target = arsenalListTable(prefix, 'weapons')
  const source = arsenalTable(prefix, key)
  const pairs: [string, string][] = [
    ['Klasse', lit(legacyClassOf(key))],
    ['Waffe', `TRIM(${q('Klassenname')})`],
  ]
  if (oldColumns.has('Bezeichnung') && newColumns.has('Beschreibung')) pairs.push(['Beschreibung', q('Bezeichnung')])
  if (oldColumns.has('Stufe') && newColumns.has('Stufe')) pairs.push(['Stufe', q('Stufe')])
  for (const c of CARRIED) if (oldColumns.has(c) && newColumns.has(c)) pairs.push([c, q(c)])
  const order = oldColumns.has('id') ? ` ORDER BY ${q('id')}` : ''
  return `INSERT INTO ${q(target)} (${pairs.map(p => q(p[0])).join(', ')}) `
    + `SELECT ${pairs.map(p => p[1]).join(', ')} FROM ${q(source)} `
    + `WHERE ${q('Klassenname')} IS NOT NULL AND TRIM(${q('Klassenname')}) <> ''${order} `
    + `ON DUPLICATE KEY UPDATE ${q(target)}.${q('Klasse')} = ${q(target)}.${q('Klasse')}`
}

export interface LegacyCompare {
  /** Zeilen mit Klassenname in der alten Tabelle */
  rows: number
  /** davon verschiedene Klassennamen (Groß/Klein egal) */
  distinct: number
  /** Zeilen der Klasse in den Waffenklassen */
  target: number
  /** Klassennamen der alten Tabelle, die in den Waffenklassen fehlen */
  missing: string[]
}

/** Zählvergleich alte Tabelle ↔ Waffenklassen einer Klasse; Klassennamen ohne Groß/Klein wie der eindeutige Schlüssel */
export function compareLegacy(oldNames: readonly (string | null)[], newNames: readonly string[]): LegacyCompare {
  const names = oldNames.map(n => (n ?? '').trim()).filter(Boolean)
  const have = new Set(newNames.map(n => n.trim().toLowerCase()))
  const seen = new Map<string, string>()
  for (const n of names) if (!seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n)
  const missing = [...seen].filter(([k]) => !have.has(k)).map(([, n]) => n)
  return { rows: names.length, distinct: seen.size, target: newNames.length, missing }
}

export interface PastedRow {
  name: string
  beschreibung: string | null
  /** nur wenn die dritte Spalte eine Stufe 0–7 ist */
  stufe: number | null
}

/**
 * Eingefügte Zeilen (Wunsch: „Einfügen aus Sheets“): Mit Tabulatoren je Zeile Name, Beschreibung, Stufe wie aus einer
 * Tabelle kopiert; ohne Tabulatoren eine Liste von Klassennamen (Komma, Leerzeichen, Zeilen, SQF-Array). Doppelte
 * (Groß/Klein egal) einmal, die erste gewinnt. Eine Kopfzeile „Waffe/Item/Item_ID/Name/Klassenname“ fällt weg.
 */
export function rowsFromPaste(text: string): PastedRow[] {
  const out: PastedRow[] = []
  const seen = new Set<string>()
  const push = (r: PastedRow) => {
    if (!r.name || seen.has(r.name.toLowerCase())) return
    seen.add(r.name.toLowerCase())
    out.push(r)
  }
  if (!text.includes('\t')) {
    for (const name of classnamesFromPaste(text)) push({ name, beschreibung: null, stufe: null })
    return out
  }
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split('\t').map(c => c.trim())
    const name = cells[0] ?? ''
    if (/^(?:waffe|item|item_id|name|klassenname)$/i.test(name)) continue
    const stage = cells[2] && /^\d$/.test(cells[2]) && Number(cells[2]) <= 7 ? Number(cells[2]) : null
    push({ name, beschreibung: cells[1] || null, stufe: stage })
  }
  return out
}
