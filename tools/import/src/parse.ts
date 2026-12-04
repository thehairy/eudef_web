/**
 * Reine Hilfsfunktionen zum Lesen der Sheets-Werte: Datumsangaben, Namen, Kopfzeilen, Freigabe-Codes.
 * Ohne Datei- und Datenbankzugriff, damit sie mit erfundenen Werten getestet werden können.
 */

export type Day = `${number}-${number}-${number}`

/** Kalendertag als "YYYY-MM-DD" */
export function toDay(year: number, month: number, dayOfMonth: number): Day | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(dayOfMonth)) return null
  const d = new Date(Date.UTC(year, month - 1, dayOfMonth))
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== dayOfMonth) return null
  return d.toISOString().slice(0, 10) as Day
}

export interface ParsedDay {
  day: Day | null
  /** Rohwert war kein vollständiges Datum (Platzhalter, nur Jahr, ungültig) */
  imprecise: boolean
}

/**
 * Datum aus einer Zelle. Google Sheets exportiert Datumszellen als Date (UTC-Mitternacht),
 * Texteingaben bleiben Text. Platzhalter wie „dd.mm.yyyy“ und die leere Datumszelle 30.12.1899
 * gelten als fehlend; eine reine Jahreszahl („2022“) als ungenau.
 */
export function parseDay(value: unknown): ParsedDay {
  if (value == null || value === '') return { day: null, imprecise: false }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return { day: null, imprecise: true }
    const day = value.toISOString().slice(0, 10) as Day
    if (day <= '1900-01-01') return { day: null, imprecise: true }
    return { day, imprecise: false }
  }
  const text = String(value).trim()
  if (text === '') return { day: null, imprecise: false }
  const de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text)
  if (de) {
    const day = toDay(+de[3]!, +de[2]!, +de[1]!)
    return day && day > '1900-01-01' ? { day, imprecise: false } : { day: null, imprecise: true }
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (iso) {
    const day = toDay(+iso[1]!, +iso[2]!, +iso[3]!)
    return { day, imprecise: !day }
  }
  return { day: null, imprecise: true }
}

/** Zahl aus einer Zelle; Komma als Dezimaltrenner erlaubt. Leer oder Text → null. */
export function parseNumber(value: unknown): number | null {
  if (value == null || value === '') return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const text = String(value).trim().replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null
  return Number(text)
}

/** Text aus einer Zelle, getrimmt; leer → '' */
export function text(value: unknown): string {
  if (value == null) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return String(value).replace(/\s+/g, ' ').trim()
}

/**
 * Schlüssel für den Namensabgleich: ohne Groß-/Kleinschreibung und ohne Leerzeichen.
 * So treffen „FooBar“ und „FooBAR“ oder „Kilo 123“ und „Kilo123“ dasselbe Mitglied.
 */
export function nameKey(name: string): string {
  return name.normalize('NFC').toLowerCase().replace(/\s+/g, '')
}

/**
 * Normalisierter Schlüssel für Rollen und Bereiche wie in der Demo („Stv. GrpFhr.“ → „stvgrpfhr“):
 * klein, Umlaute ohne Punkte, ß → ss, alles außer Buchstaben und Ziffern entfernt.
 */
export function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

/**
 * Mehrere Personen in einer Zelle trennen: an „,“, „/“, „;“ und „ und “.
 * Klammern („Alpha (Bravo)“) werden aufgelöst, der Inhalt zählt als weiterer Name.
 */
export function splitNames(value: unknown): string[] {
  const raw = text(value)
  if (!raw) return []
  return raw
    .replace(/[()]/g, ',')
    .split(/\s*[,/;]\s*|\s+und\s+/i)
    .map(s => s.trim())
    .filter(Boolean)
}

/** Kopfzeile einer Einsatzspalte: „21.11.2026: Operation X“, „16.11.2024 Operation Y“, „27.08 "Titel"“ */
export interface OperationHeader {
  dayOfMonth: number
  month: number
  /** Fehlt bei einigen Einsätzen von 2024; wird aus der Spaltenfolge abgeleitet */
  year: number | null
  title: string
}

export function parseOperationHeader(value: unknown): OperationHeader | null {
  const raw = text(value)
  const m = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?\s*:*\s*(.*)$/.exec(raw)
  if (!m) return null
  const title = m[4]!.trim().replace(/^["„“](.*)["“”]$/, '$1').trim()
  if (!title) return null
  return { dayOfMonth: +m[1]!, month: +m[2]!, year: m[3] ? +m[3] : null, title }
}

/**
 * Jahr für Einsätze ohne Jahreszahl ableiten. Die Spalten laufen von neu nach alt:
 * Das Jahr ist das des zuletzt gelesenen (neueren) Einsatzes, außer das Datum läge danach – dann ein Jahr früher.
 */
export function inferYear(header: OperationHeader, newer: Day | null): Day | null {
  if (header.year != null) return toDay(header.year, header.month, header.dayOfMonth)
  if (!newer) return null
  const year = +newer.slice(0, 4)
  const candidate = toDay(year, header.month, header.dayOfMonth)
  if (candidate && candidate <= newer) return candidate
  return toDay(year - 1, header.month, header.dayOfMonth)
}

export type EventType = 'main_event' | 'off_duty' | 'drill' | 'training'

/** Art aus dem Titel: Offduty, Manöver, Ausbildung, sonst Hauptevent */
export function eventTypeFromTitle(title: string): EventType {
  const t = slug(title)
  if (t.includes('offduty')) return 'off_duty'
  if (t.includes('manover')) return 'drill'
  if (t.startsWith('ausbildung')) return 'training'
  return 'main_event'
}

/** Ausgefallene Termine stehen als Spalte ohne Teilnehmer in „OPs 24“ */
export function isCancelledTitle(title: string): boolean {
  return /^ausgefallen\b/i.test(title.trim())
}

export type UnlockLevel = 'X' | '1' | '2' | 'N'

/**
 * Freigabe-Code der Matrix „Rollen“: X frei, 1-UP, 2-UP, V verboten, NE nicht existent.
 * NE wird vorerst wie V als verboten (N) geführt, die Herkunft bleibt in `source` erhalten.
 */
export function parseUnlockCode(value: unknown): { level: UnlockLevel, source: string } | null {
  const code = text(value).toUpperCase().replace(/\s+/g, '')
  switch (code) {
    case 'X': return { level: 'X', source: 'X' }
    case '1-UP': case '1UP': return { level: '1', source: '1-UP' }
    case '2-UP': case '2UP': return { level: '2', source: '2-UP' }
    case 'V': return { level: 'N', source: 'V' }
    case 'NE': return { level: 'N', source: 'NE' }
    default: return null
  }
}

/** Rang ohne Fußnoten-Sternchen („Fahnenjunker*“ → „Fahnenjunker“) */
export function cleanRankName(value: string): string {
  return value.replace(/\*+$/, '').trim()
}
