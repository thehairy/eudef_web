/**
 * Arsenal › Import aus dem Arsenal-Script: Die Waffenklassen stehen heute je Stufe in einer SQF-Datei
 * (`Klassen/<Pool>/fn_Klasse_<Pool>_<Rang>.sqf`, Inhalt ein Array mit Klassennamen). Hier wird nur gelesen und geplant:
 * Kommentare entfernen, das erste Array nehmen (in den „None“-Dateien hängt danach Code für Missionsitems an, der bleibt
 * im SQF), Datei → Waffenklasse und Stufe, Doppelte je Waffenklasse auf die niedrigste Stufe zusammenführen.
 * Items, Kleidung und Basis-Items bleiben im SQF (Entscheidung 09.12.2026) und werden übersprungen.
 */
import { ARSENAL_CLASSES, type ArsenalClassKey } from './arsenal.ts'

/** Rang im Dateinamen → Stufe (wie die Ordner im Script) */
export const ARSENAL_FILE_STAGE: Readonly<Record<string, number>> = {
  None: 0,
  Gefreiter: 1,
  Obergefreiter: 2,
  Hauptgefreiter: 3,
  Stabsgefreiter: 4,
  Oberstabsgefreiter: 5,
  Korporal: 6,
  Stabskorporal: 7,
}

/** Gültiger Klassenname: wie in Arma-Configs (Buchstaben, Ziffern, _, auch - und .), höchstens 255 Zeichen */
export const ARMA_CLASSNAME = /^[\w.-]{1,255}$/
export const isArmaClassname = (v: string) => ARMA_CLASSNAME.test(v)

const FILE = /(?:^|\/)(?:Klassen\/([^/]+)\/)?fn_Klasse_([^/]+)_([A-Za-z]+)\.sqf$/i

/**
 * Datei der Waffenklassen? Liefert Waffenklasse und Stufe, sonst null (Items, Kleidung, Rollen, anderes). Mit Ordner
 * (aus dem ZIP) muss der Ordner zur Waffenklasse passen; einzeln hochgeladene Dateien zählen nach dem Dateinamen.
 */
export function arsenalFileOf(path: string): { key: ArsenalClassKey, stage: number } | null {
  const p = path.replaceAll('\\', '/')
  const m = FILE.exec(p)
  if (!m) return null
  const [, dir, pool, rank] = m
  if (dir ? dir.toLowerCase() !== pool!.toLowerCase() : /(?:^|\/)Klassen\//i.test(p)) return null
  const cls = ARSENAL_CLASSES.find(c => c.pool.toLowerCase() === pool!.toLowerCase())
  const stage = Object.entries(ARSENAL_FILE_STAGE).find(([r]) => r.toLowerCase() === rank!.toLowerCase())?.[1]
  return cls && stage !== undefined ? { key: cls.key, stage } : null
}

/** Kommentare (// und /* *\/) entfernen, Zeichenketten bleiben unberührt */
export function stripSqfComments(text: string): string {
  let out = ''
  let i = 0
  while (i < text.length) {
    const c = text[i]!
    if (c === '"' || c === '\'') {
      // SQF: Anführungszeichen in Zeichenketten werden verdoppelt
      let j = i + 1
      while (j < text.length) {
        if (text[j] === c) {
          if (text[j + 1] === c) {
            j += 2
            continue
          }
          break
        }
        j++
      }
      out += text.slice(i, j + 1)
      i = j + 1
    }
    else if (c === '/' && text[i + 1] === '/') {
      const nl = text.indexOf('\n', i)
      i = nl < 0 ? text.length : nl
    }
    else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      i = end < 0 ? text.length : end + 2
    }
    else {
      out += c
      i++
    }
  }
  return out
}

/** Zeichenketten im ersten Array der Datei (ohne Kommentare); null, wenn es keines gibt */
export function sqfFirstArray(text: string): string[] | null {
  const src = stripSqfComments(text)
  let depth = 0
  let started = false
  const items: string[] = []
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!
    if (c === '"' || c === '\'') {
      let j = i + 1
      let s = ''
      while (j < src.length) {
        if (src[j] === c) {
          if (src[j + 1] === c) {
            s += c
            j += 2
            continue
          }
          break
        }
        s += src[j]
        j++
      }
      if (started) items.push(s)
      i = j
    }
    else if (c === '[') {
      depth++
      started = true
    }
    else if (c === ']' && started) {
      depth--
      if (depth === 0) return items
    }
  }
  return started ? items : null
}

export interface ArsenalImportEntry {
  key: ArsenalClassKey
  stage: number
  klassenname: string
  /** Datei, aus der der Eintrag stammt (Anzeige) */
  file: string
}

export interface ArsenalImportFile {
  path: string
  key: ArsenalClassKey
  stage: number
  count: number
}

export interface ArsenalParseResult {
  entries: ArsenalImportEntry[]
  files: ArsenalImportFile[]
  /** Dateien unter Klassen/, die nicht zu den Waffenklassen gehören (Items, Kleidung, Rollen …) */
  skipped: string[]
  /** Ungültige Klassennamen (mit Datei), werden nicht übernommen */
  invalid: { file: string, value: string }[]
  /** Dateien ohne Array */
  unreadable: string[]
}

/** Dateien (Pfad + Inhalt) lesen; nur Waffenklassen-Dateien werden ausgewertet */
export function parseArsenalFiles(files: readonly { path: string, text: string }[]): ArsenalParseResult {
  const res: ArsenalParseResult = { entries: [], files: [], skipped: [], invalid: [], unreadable: [] }
  const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path))
  for (const f of sorted) {
    const at = arsenalFileOf(f.path)
    if (!at) {
      if (/(?:^|\/)Klassen\//i.test(f.path.replaceAll('\\', '/')) && /\.sqf$/i.test(f.path)) res.skipped.push(f.path)
      continue
    }
    const items = sqfFirstArray(f.text)
    if (!items) {
      res.unreadable.push(f.path)
      continue
    }
    let count = 0
    for (const raw of items) {
      const value = raw.trim()
      if (!value) continue
      if (!isArmaClassname(value)) {
        res.invalid.push({ file: f.path, value })
        continue
      }
      res.entries.push({ key: at.key, stage: at.stage, klassenname: value, file: f.path })
      count++
    }
    res.files.push({ path: f.path, key: at.key, stage: at.stage, count })
  }
  return res
}

export interface ArsenalImportRow {
  klassenname: string
  stage: number
}

export interface ArsenalImportClassPlan {
  key: ArsenalClassKey
  /** Einträge in den Dateien (mit Doppelten) */
  found: number
  /** Zeilen nach dem Zusammenführen, sortiert nach Stufe, dann Reihenfolge in der Datei */
  rows: ArsenalImportRow[]
  /** Mehrfach vorhandene Klassennamen mit allen Stufen; übernommen wird die niedrigste */
  duplicates: { klassenname: string, stages: number[] }[]
}

/**
 * Je Waffenklasse eine Zeile pro Klassenname. Steht ein Name in mehreren Stufen, gilt die niedrigste (das Script
 * zählt die Stufen aufsteigend zusammen, eine höhere Stufe brächte also nichts). Groß-/Kleinschreibung zählt als gleich,
 * wie in Arma.
 */
export function planArsenalImport(entries: readonly Pick<ArsenalImportEntry, 'key' | 'stage' | 'klassenname'>[]): ArsenalImportClassPlan[] {
  return ARSENAL_CLASSES.map((cls) => {
    const mine = entries.filter(e => e.key === cls.key)
    const byName = new Map<string, { klassenname: string, stages: number[], first: number }>()
    mine.forEach((e, i) => {
      const k = e.klassenname.toLowerCase()
      const hit = byName.get(k)
      if (hit) hit.stages.push(e.stage)
      else byName.set(k, { klassenname: e.klassenname, stages: [e.stage], first: i })
    })
    const all = [...byName.values()]
    const rows = all
      .map(x => ({ klassenname: x.klassenname, stage: Math.min(...x.stages), first: x.first }))
      .sort((a, b) => a.stage - b.stage || a.first - b.first)
      .map(({ klassenname, stage }) => ({ klassenname, stage }))
    const duplicates = all.filter(x => x.stages.length > 1).map(x => ({ klassenname: x.klassenname, stages: [...x.stages].sort((a, b) => a - b) }))
    return { key: cls.key, found: mine.length, rows, duplicates }
  })
}

/** Klassennamen aus eingefügtem Text (Liste, Komma, Zeilen, auch ein SQF-Array mit Anführungszeichen) */
export function classnamesFromPaste(text: string): string[] {
  const quoted = sqfFirstArray(text.includes('[') ? text : `[${text}]`)
  const raw = quoted && quoted.length ? quoted : text.split(/[\s,;]+/)
  const seen = new Set<string>()
  const out: string[] = []
  for (const v of raw.map(x => x.trim()).filter(Boolean)) {
    if (seen.has(v.toLowerCase())) continue
    seen.add(v.toLowerCase())
    out.push(v)
  }
  return out
}
