/**
 * Arsenal › Import für die neue Struktur (Waffenklassen, Itemklassen, Arsenal): Die ZIP des Arsenal-Scripts wird im
 * Browser gelesen, hier nur ausgewertet und geplant.
 * - `Klassen/<Klasse>/fn_Klasse_<Klasse>_<Rang>.sqf` → Waffenklassen: Klasse = Ordner, Stufe aus dem Rang. Steht eine
 *   Waffe in mehreren Stufen einer Klasse, gilt die niedrigste (wie beim bisherigen Import).
 * - `Klassen/Items/fn_Klasse_Items_<Name>.sqf` und `Klassen/Attire/…` → Itemklassen mit Klasse `Items_<Name>` bzw.
 *   `Attire_<Name>` (beide Ordner kennen z. B. DMR). Vorlagen (`…_0Vorlage`) zählen nicht.
 * - `Content/<Typ>.hpp` → Arsenal mit Typ = Dateiname. Zuordnung: alle `fn_Arsenal_<Name>.sqf`, die die Datei per
 *   `#include` einbinden. Steht ein Item in mehreren Typen, wird es eine Zeile (Item_ID ist eindeutig): Typ = der Typ,
 *   den die meisten gewählten Arsenale einbinden (Gleichstand: alphabetisch), Zuordnung = alle Arsenale zusammen.
 * Ein Kommentar hinter Einträgen in derselben Zeile (`"a","b" // Text`) wird deren Beschreibung.
 */
import { ARMA_CLASSNAME, ARSENAL_FILE_STAGE, stripSqfComments } from './arsenal-import.ts'
import { isArsenalName } from './arsenal-lists.ts'

export interface SqfEntry {
  value: string
  /** Kommentar hinter dem Eintrag in derselben Zeile */
  note: string | null
}

/**
 * Zeichenketten einer SQF-/HPP-Datei mit Kommentar aus derselben Zeile. `firstArray`: nur das erste Array (in den
 * Waffen-Dateien „None“ folgt danach Code); null, wenn es keines gibt. Sonst alle Zeichenketten außerhalb von Kommentaren.
 */
export function sqfEntries(text: string, opts: { firstArray: boolean }): SqfEntry[] | null {
  const out: SqfEntry[] = []
  let line: SqfEntry[] = []
  let depth = 0
  let started = !opts.firstArray
  let i = 0
  while (i < text.length) {
    const c = text[i]!
    if (c === '\n') {
      line = []
      i++
    }
    else if (c === '"' || c === '\'') {
      let j = i + 1
      let s = ''
      while (j < text.length) {
        if (text[j] === c) {
          if (text[j + 1] === c) {
            s += c
            j += 2
            continue
          }
          break
        }
        s += text[j]
        j++
      }
      if (started && (!opts.firstArray || depth > 0)) {
        const e = { value: s, note: null }
        out.push(e)
        line.push(e)
      }
      i = j + 1
    }
    else if (c === '/' && text[i + 1] === '/') {
      const nl = text.indexOf('\n', i)
      const end = nl < 0 ? text.length : nl
      const note = text.slice(i + 2, end).trim()
      // Auskommentierte Einträge („//"x",“) sind keine Beschreibung
      if (note && !/["']/.test(note)) for (const e of line) e.note ??= note.slice(0, 500)
      i = end
    }
    else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      const stop = end < 0 ? text.length : end + 2
      if (text.slice(i, stop).includes('\n')) line = []
      i = stop
    }
    else {
      if (opts.firstArray && c === '[') {
        depth++
        started = true
      }
      else if (opts.firstArray && c === ']' && started) {
        depth--
        if (depth === 0) return out
      }
      i++
    }
  }
  return started ? out : null
}

/** Typen (Content-Dateien), die eine Arsenal-Datei per #include einbindet, in Reihenfolge, ohne Doppelte */
export function contentIncludes(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const m of stripSqfComments(text).matchAll(/#include\s+["<]([^">]+)[">]/g)) {
    const hit = /(?:^|[\\/])Content[\\/]([^\\/]+)\.hpp$/i.exec(m[1]!.trim())
    if (!hit || seen.has(hit[1]!.toLowerCase())) continue
    seen.add(hit[1]!.toLowerCase())
    out.push(hit[1]!)
  }
  return out
}

export type ScriptFile
  = | { kind: 'weapons', klasse: string, stage: number }
    | { kind: 'items', klasse: string }
    | { kind: 'content', typ: string }
    | { kind: 'arsenal', name: string }
    | { kind: 'skip', why: string }

const ITEM_FILE = /(?:^|\/)Klassen\/(Items|Attire)\/fn_Klasse_(Items|Attire)_([^/]+)\.sqf$/i
const WEAPON_FILE = /(?:^|\/)Klassen\/([^/]+)\/fn_Klasse_([^/]+)_([A-Za-z]+)\.sqf$/i
const CONTENT_FILE = /(?:^|\/)Content\/([^/]+)\.hpp$/i
const ARSENAL_FILE = /(?:^|\/)fn_Arsenal_([^/]+)\.sqf$/i
const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1).toLowerCase()

/** Was ist diese Datei? null = gehört nicht zum Import (andere Ordner, Rollen-Dateien …) */
export function scriptFileOf(path: string): ScriptFile | null {
  const p = path.replaceAll('\\', '/')
  const item = ITEM_FILE.exec(p)
  if (item) {
    const [, dir, prefix, name] = item
    if (dir!.toLowerCase() !== prefix!.toLowerCase()) return { kind: 'skip', why: 'Ordner passt nicht zum Dateinamen' }
    if (/^0?vorlage/i.test(name!)) return { kind: 'skip', why: 'Vorlage' }
    const klasse = `${cap(dir!)}_${name}`
    return isArsenalName(klasse) ? { kind: 'items', klasse } : { kind: 'skip', why: `„${klasse}“ ist kein gültiger Klassenname` }
  }
  const weapon = WEAPON_FILE.exec(p)
  if (weapon) {
    const [, dir, pool, rank] = weapon
    if (dir!.toLowerCase() !== pool!.toLowerCase()) return { kind: 'skip', why: 'Ordner passt nicht zum Dateinamen' }
    const stage = Object.entries(ARSENAL_FILE_STAGE).find(([r]) => r.toLowerCase() === rank!.toLowerCase())?.[1]
    if (stage === undefined) return { kind: 'skip', why: `Rang „${rank}“ unbekannt` }
    return isArsenalName(dir!) ? { kind: 'weapons', klasse: dir!, stage } : { kind: 'skip', why: `„${dir}“ ist kein gültiger Klassenname` }
  }
  const content = CONTENT_FILE.exec(p)
  if (content) return isArsenalName(content[1]!) ? { kind: 'content', typ: content[1]! } : { kind: 'skip', why: `„${content[1]}“ ist kein gültiger Typ` }
  const arsenal = ARSENAL_FILE.exec(p)
  if (arsenal && !/(?:^|\/)Klassen\//i.test(p)) return isArsenalName(arsenal[1]!) ? { kind: 'arsenal', name: arsenal[1]! } : { kind: 'skip', why: `„${arsenal[1]}“ ist kein gültiger Arsenal-Name` }
  return null
}

/** Datei, die der Import liest (für die ZIP; auch Übersprungene, damit die Vorschau sie nennt) */
export const isScriptImportFile = (path: string) => scriptFileOf(path) !== null

export interface ScriptRow {
  /** Klasse bzw. Typ */
  group: string
  name: string
  note: string | null
  /** nur Waffenklassen */
  stage?: number
  file: string
}

export interface ScriptFileInfo {
  path: string
  kind: 'weapons' | 'items' | 'content' | 'arsenal'
  /** Klasse, Typ bzw. Arsenal */
  name: string
  count: number
}

export interface ScriptArsenal {
  name: string
  /** eingebundene Typen */
  types: string[]
  file: string
}

export interface ScriptParseResult {
  weapons: ScriptRow[]
  items: ScriptRow[]
  content: ScriptRow[]
  arsenals: ScriptArsenal[]
  files: ScriptFileInfo[]
  /** Dateien, die zu einem Teil gehören könnten, aber übersprungen werden (mit Grund) */
  skipped: { path: string, why: string }[]
  /** Ungültige Klassennamen, werden nicht übernommen */
  invalid: { file: string, value: string }[]
}

/** Dateien (Pfad + Inhalt) auswerten */
export function parseScriptFiles(files: readonly { path: string, text: string }[]): ScriptParseResult {
  const res: ScriptParseResult = { weapons: [], items: [], content: [], arsenals: [], files: [], skipped: [], invalid: [] }
  const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path))
  for (const f of sorted) {
    const at = scriptFileOf(f.path)
    if (!at) continue
    if (at.kind === 'skip') {
      res.skipped.push({ path: f.path, why: at.why })
      continue
    }
    if (at.kind === 'arsenal') {
      const types = contentIncludes(f.text)
      // Hilfsdateien (Berechnung, Spieler-Items …) binden keine Content-Datei ein
      if (!types.length) continue
      res.arsenals.push({ name: at.name, types, file: f.path })
      res.files.push({ path: f.path, kind: 'arsenal', name: at.name, count: types.length })
      continue
    }
    const entries = sqfEntries(f.text, { firstArray: at.kind !== 'content' })
    if (!entries) {
      res.skipped.push({ path: f.path, why: 'kein Array gefunden' })
      continue
    }
    const group = at.kind === 'content' ? at.typ : at.klasse
    const target = at.kind === 'weapons' ? res.weapons : at.kind === 'items' ? res.items : res.content
    let count = 0
    for (const e of entries) {
      const name = e.value.trim()
      if (!name) continue
      if (!ARMA_CLASSNAME.test(name)) {
        res.invalid.push({ file: f.path, value: name })
        continue
      }
      target.push({ group, name, note: e.note, ...(at.kind === 'weapons' ? { stage: at.stage } : {}), file: f.path })
      count++
    }
    res.files.push({ path: f.path, kind: at.kind, name: group, count })
  }
  return res
}

/* ------------------------------------------------------------------ Plan */

export interface ScriptPlanRow {
  group: string
  name: string
  beschreibung: string | null
  stufe?: number
  zuordnung?: string[]
}

export interface ScriptPlanGroup {
  group: string
  /** Einträge in den Dateien (mit Doppelten) */
  found: number
  rows: number
}

export interface ScriptPlanArsenal {
  name: string
  types: string[]
  /** Bindet dieselben Typen ein wie dieses Arsenal und heißt wie eine Variante davon (z. B. Basis_Compiled) */
  sameAs: string | null
}

export interface ScriptPlan {
  weapons: { rows: ScriptPlanRow[], groups: ScriptPlanGroup[], merged: { group: string, name: string, stages: number[] }[] }
  items: { rows: ScriptPlanRow[], groups: ScriptPlanGroup[], merged: { group: string, name: string }[] }
  loadouts: {
    rows: ScriptPlanRow[]
    /** je Typ: Zeilen nach dem Zusammenführen und gewählte Arsenale, die ihn einbinden */
    groups: (ScriptPlanGroup & { arsenals: string[] })[]
    /** Items aus mehreren Typen: gewählter Typ und alle Typen */
    merged: { name: string, typ: string, types: string[] }[]
    /** Items, die kein gewähltes Arsenal einbindet */
    unassigned: number
  }
  arsenals: ScriptPlanArsenal[]
}

const key = (v: string) => v.toLowerCase()

/** Arsenale mit Vorschlag, welche als Variante eines anderen zählen (Standard: nicht gewählt) */
export function scriptArsenals(arsenals: readonly ScriptArsenal[]): ScriptPlanArsenal[] {
  const sig = (a: ScriptArsenal) => [...a.types].map(key).sort().join('|')
  const sorted = [...arsenals].sort((a, b) => a.name.localeCompare(b.name))
  return sorted.map((a) => {
    const base = sorted.find(o => o !== a && key(a.name).startsWith(`${key(o.name)}_`) && sig(o) === sig(a))
    return { name: a.name, types: a.types, sameAs: base?.name ?? null }
  })
}

function groupsOf(found: readonly ScriptRow[], rows: readonly ScriptPlanRow[]): ScriptPlanGroup[] {
  const names = [...new Set(found.map(r => r.group))].sort((a, b) => a.localeCompare(b))
  return names.map(g => ({ group: g, found: found.filter(r => r.group === g).length, rows: rows.filter(r => r.group === g).length }))
}

/**
 * Drei Tabellen planen. `chosen`: Arsenale, die in die Zuordnung kommen (Standard: alle außer Varianten mit gleichen
 * Typen). Groß-/Kleinschreibung zählt beim Zusammenführen als gleich, wie in Arma.
 */
export function planScriptImport(res: ScriptParseResult, chosen?: readonly string[]): ScriptPlan {
  const arsenals = scriptArsenals(res.arsenals)
  const picked = new Set((chosen ?? arsenals.filter(a => !a.sameAs).map(a => a.name)).map(key))
  const active = arsenals.filter(a => picked.has(key(a.name)))

  // Waffenklassen: je Klasse + Waffe die niedrigste Stufe, Reihenfolge nach Stufe, dann Datei
  const weaponMap = new Map<string, { row: ScriptPlanRow, stages: number[], first: number }>()
  res.weapons.forEach((r, i) => {
    const k = `${key(r.group)}\u0000${key(r.name)}`
    const stage = r.stage ?? 0
    const hit = weaponMap.get(k)
    if (!hit) {
      weaponMap.set(k, { row: { group: r.group, name: r.name, beschreibung: r.note, stufe: stage }, stages: [stage], first: i })
      return
    }
    hit.stages.push(stage)
    // Schreibweise, Beschreibung und Platz kommen aus der niedrigsten Stufe, die gilt
    if (stage < hit.row.stufe!) Object.assign(hit, { row: { ...hit.row, name: r.name, beschreibung: r.note ?? hit.row.beschreibung, stufe: stage }, first: i })
    else hit.row.beschreibung ??= r.note
  })
  const weaponAll = [...weaponMap.values()]
  const weaponRows = weaponAll
    .sort((a, b) => a.row.group.localeCompare(b.row.group) || a.row.stufe! - b.row.stufe! || a.first - b.first)
    .map(w => w.row)

  // Itemklassen: je Klasse + Item einmal
  const itemMap = new Map<string, { row: ScriptPlanRow, n: number }>()
  for (const r of res.items) {
    const k = `${key(r.group)}\u0000${key(r.name)}`
    const hit = itemMap.get(k)
    if (hit) {
      hit.n++
      hit.row.beschreibung ??= r.note
    }
    else itemMap.set(k, { row: { group: r.group, name: r.name, beschreibung: r.note }, n: 1 })
  }
  const itemRows = [...itemMap.values()].map(x => x.row).sort((a, b) => a.group.localeCompare(b.group))

  // Arsenal: je Item_ID eine Zeile
  const typeArsenals = new Map<string, string[]>()
  for (const a of active) for (const t of a.types) typeArsenals.set(key(t), [...(typeArsenals.get(key(t)) ?? []), a.name])
  const arsenalsOf = (typ: string) => typeArsenals.get(key(typ)) ?? []
  const loadMap = new Map<string, { name: string, types: string[], note: string | null }>()
  for (const r of res.content) {
    const hit = loadMap.get(key(r.name))
    if (hit) {
      if (!hit.types.some(t => key(t) === key(r.group))) hit.types.push(r.group)
      hit.note ??= r.note
    }
    else loadMap.set(key(r.name), { name: r.name, types: [r.group], note: r.note })
  }
  const merged: ScriptPlan['loadouts']['merged'] = []
  const loadRows: ScriptPlanRow[] = [...loadMap.values()].map((x) => {
    const typ = [...x.types].sort((a, b) => arsenalsOf(b).length - arsenalsOf(a).length || a.localeCompare(b))[0]!
    const set = new Map<string, string>()
    for (const t of x.types) for (const a of arsenalsOf(t)) set.set(key(a), a)
    if (x.types.length > 1) merged.push({ name: x.name, typ, types: [...x.types].sort((a, b) => a.localeCompare(b)) })
    return { group: typ, name: x.name, beschreibung: x.note, zuordnung: [...set.values()].sort((a, b) => a.localeCompare(b)) }
  }).sort((a, b) => a.group.localeCompare(b.group))

  return {
    weapons: {
      rows: weaponRows,
      groups: groupsOf(res.weapons, weaponRows),
      merged: weaponAll.filter(w => w.stages.length > 1).map(w => ({ group: w.row.group, name: w.row.name, stages: [...w.stages].sort((a, b) => a - b) })),
    },
    items: {
      rows: itemRows,
      groups: groupsOf(res.items, itemRows),
      merged: [...itemMap.values()].filter(x => x.n > 1).map(x => ({ group: x.row.group, name: x.row.name })),
    },
    loadouts: {
      rows: loadRows,
      groups: groupsOf(res.content, loadRows).map(g => ({ ...g, arsenals: arsenalsOf(g.group) })),
      merged,
      unassigned: loadRows.filter(r => !r.zuordnung!.length).length,
    },
    arsenals,
  }
}
