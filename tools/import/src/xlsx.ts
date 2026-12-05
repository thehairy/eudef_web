import ExcelJS from 'exceljs'

/**
 * Zugriff auf xlsx-Zellen mit Trennung von Eingabe und Formel. Die Sheets mischen Handeinträge
 * und Formeln; importiert werden nur Eingaben, Formelergebnisse dienen höchstens als Prüfwert
 * (Ausnahme: abgeleitete Freigaben der Rollen-Matrix, siehe readUnlocks).
 */

export type Workbook = ExcelJS.Workbook
export type Worksheet = ExcelJS.Worksheet

export async function readWorkbook(path: string): Promise<Workbook> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(path)
  return wb
}

export function requireSheet(wb: Workbook, name: string): Worksheet {
  const ws = wb.getWorksheet(name)
  if (!ws) throw new Error(`Blatt „${name}“ fehlt in der Datei.`)
  return ws
}

type Raw = ExcelJS.CellValue

function formulaOf(v: Raw): string | null {
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    if ('formula' in v && typeof v.formula === 'string') return v.formula
    if ('sharedFormula' in v && typeof v.sharedFormula === 'string') return v.sharedFormula
  }
  return null
}

/** Formel ohne Zellbezug und Funktion, z. B. „=300+8+0.5“: zählt als Eingabe */
export function isConstantFormula(formula: string): boolean {
  return /^[\d\s.+\-*/()]+$/.test(formula)
}

function plain(v: unknown): unknown {
  if (v == null) return null
  if (v instanceof Date) return v
  if (typeof v === 'object') {
    if ('richText' in v && Array.isArray(v.richText)) return v.richText.map((t: { text: string }) => t.text).join('')
    if ('text' in v) return (v as { text: unknown }).text
    if ('error' in v) return null
    if ('result' in v) return plain((v as { result: unknown }).result)
    // Formel ohne gespeichertes Ergebnis, Hyperlink ohne Text u. Ä.
    return null
  }
  return v
}

export interface CellInfo {
  /** Eingabe (oder konstante Formel); null bei Formeln */
  input: unknown
  /** Angezeigter Wert: Eingabe oder Formelergebnis */
  shown: unknown
  isFormula: boolean
  formula: string | null
  address: string
}

export function cell(ws: Worksheet, row: number, col: number): CellInfo {
  const c = ws.getCell(row, col)
  const v = c.value
  // Bei geteilten Formeln liefert ExcelJS über `formula` die auf diese Zelle übertragene Formel
  const formula = typeof c.formula === 'string' && c.formula ? c.formula : formulaOf(v)
  const shown = plain(v)
  if (formula != null && !isConstantFormula(formula)) return { input: null, shown, isFormula: true, formula, address: c.address }
  return { input: shown, shown, isFormula: false, formula, address: c.address }
}

/** Zelle ist Teil eines Verbunds, aber nicht dessen erste Zelle (ExcelJS liefert dort den Wert der ersten Zelle) */
export function isMergedSlave(ws: Worksheet, row: number, col: number): boolean {
  const c = ws.getCell(row, col)
  return c.isMerged && c.master.address !== c.address
}

/** Eingabe einer Zelle (Formeln → null) */
export function input(ws: Worksheet, row: number, col: number): unknown {
  return cell(ws, row, col).input
}

/** Angezeigter Wert (auch Formelergebnis) */
export function shown(ws: Worksheet, row: number, col: number): unknown {
  return cell(ws, row, col).shown
}

/** Spaltennummer aus Buchstaben („A“ → 1, „AA“ → 27) */
export function col(letters: string): number {
  let n = 0
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}
