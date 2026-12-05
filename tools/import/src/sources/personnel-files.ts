import { parseDay, text } from '../parse.ts'
import type { PersonnelFilesData, StagedPersonnelFile, StagedRecord } from '../staging.ts'
import { requireSheet, shown } from '../xlsx.ts'
import type { Workbook, Worksheet } from '../xlsx.ts'

/**
 * Leser für „Personalakten 2.0“ (xlsx-Export).
 * - „Übersicht“: Nr., Name, Letzte Änderung, Erstellt, Geschlossen → welches Blatt zu wem gehört und ob die Akte geschlossen ist.
 * - Blätter „01“ … „nn“: je Akte Datum, Aktion, Text, Rang?, Bild, Eingetragen von, Kommentar, Sanktion.
 * „Text“ ist meist eine Formel aus der Aktion („zum“, „Bestellt zum“); gelesen wird der angezeigte Wert.
 * „Bild“ (Rangabzeichen per SVERWEIS) wird nicht gebraucht. Spalten werden über die Kopfzeile gefunden.
 */

const HEADERS = { date: 'Datum', action: 'Aktion', text: 'Text', target: 'Rang?', by: 'Eingetragen von', comment: 'Kommentar', penalty: 'Sanktion' } as const

function headerCols(ws: Worksheet): Record<keyof typeof HEADERS, number> {
  const found: Partial<Record<keyof typeof HEADERS, number>> = {}
  for (let c = 1; c <= Math.max(ws.columnCount, 8); c++) {
    const t = text(shown(ws, 1, c))
    for (const [k, label] of Object.entries(HEADERS) as [keyof typeof HEADERS, string][]) if (t === label && !found[k]) found[k] = c
  }
  for (const [k, label] of Object.entries(HEADERS) as [keyof typeof HEADERS, string][]) {
    if (!found[k]) throw new Error(`Personalakten, Blatt „${ws.name}“: Kopfzelle „${label}“ fehlt`)
  }
  return found as Record<keyof typeof HEADERS, number>
}

function readEntries(ws: Worksheet): StagedRecord[] {
  const col = headerCols(ws)
  const entries: StagedRecord[] = []
  for (let r = 2; r <= ws.rowCount; r++) {
    const v = (c: number) => text(shown(ws, r, c))
    const action = v(col.action)
    const target = v(col.target)
    const by = v(col.by)
    const comment = v(col.comment)
    const penalty = v(col.penalty).replace(/^\.$/, '')
    const rawDate = shown(ws, r, col.date)
    // Leere Vorlagenzeilen haben nur Formeln in „Text“/„Bild“
    if (!action && !target && !by && !comment && !penalty && (rawDate == null || rawDate === '')) continue
    entries.push({ date: parseDay(rawDate).day, action, text: v(col.text), target, by, comment, penalty, origin: `${ws.name}!A${r}` })
  }
  return entries
}

export function readPersonnelFiles(wb: Workbook): PersonnelFilesData {
  const notes: string[] = []
  const ws = requireSheet(wb, 'Übersicht')
  const header = [1, 2, 3, 4, 5].map(c => text(shown(ws, 1, c)))
  const cNo = header.indexOf('Nr.') + 1
  const cName = header.indexOf('Name') + 1
  const cCreated = header.indexOf('Erstellt') + 1
  const cClosed = header.indexOf('Geschlossen') + 1
  if (!cNo || !cName || !cClosed) throw new Error('Personalakten, „Übersicht“: Kopfzeile Nr. / Name / Geschlossen fehlt')

  const files: StagedPersonnelFile[] = []
  for (let r = 2; r <= ws.rowCount; r++) {
    const name = text(shown(ws, r, cName))
    const no = Number(shown(ws, r, cNo))
    if (!name || !Number.isInteger(no)) continue
    const sheetName = String(no).padStart(2, '0')
    const sheet = wb.getWorksheet(sheetName)
    if (!sheet) {
      notes.push(`Personalakte Nr. ${no}: Blatt „${sheetName}“ fehlt`)
      continue
    }
    files.push({
      sheet: sheetName,
      name,
      createdOn: cCreated ? parseDay(shown(ws, r, cCreated)).day : null,
      closedOn: parseDay(shown(ws, r, cClosed)).day,
      entries: readEntries(sheet),
      origin: `Übersicht!B${r}`,
    })
  }
  return { files, notes }
}
