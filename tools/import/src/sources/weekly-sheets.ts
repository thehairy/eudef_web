import { parseDay, text } from '../parse.ts'
import type { StagedWeek, StagedWeekResponse, StagedWeekSlot, WeeklySheetsData } from '../staging.ts'
import type { Workbook, Worksheet } from '../xlsx.ts'
import { isMergedSlave, shown } from '../xlsx.ts'

/**
 * Leser für „Operationen 24-26“: ein Wochenblatt je Einsatz (24KW 41 … 26KW46).
 * Das Layout hat sich mehrfach geändert (Spalten verschoben, „Kern Inf“, „Rang“, „Team“ statt „Buddy-Team“,
 * Teilnahmeübersicht ab 2026). Deshalb wird alles über Beschriftungen gefunden:
 * - Kopf: „Ansprechpar(t)ner:“, „Missionsbauer:“, Titel zwei Zeilen über der Karte, Datum, „Uhrzeit:“, Status („Event Abgeschlossen“ …)
 * - Slotblöcke: jede Zelle „Rolle:“; Gruppenname darüber, Spalten „Buddy-Team“/„Team“, „Spieler“, „Kontrolle“/„Check“,
 *   rechts daneben das Kennzeichen (A, V, E …)
 * - Rückmeldungen: Kopf „Spielername“ | „Status“ | „Kommentar“ (auch zweispaltig)
 * Formelspalten („Benötigter Bereich“, „Stufe des Spielers“ …) verweisen auf eine andere Datei und stehen im Export auf #REF!;
 * sie werden nicht gelesen.
 */

type Grid = Map<string, unknown>
const key = (r: number, c: number) => `${r}:${c}`

function gridOf(ws: Worksheet): { grid: Grid, rows: number, cols: number } {
  const grid: Grid = new Map()
  let cols = 0
  ws.eachRow({ includeEmpty: false }, (row, r) => {
    row.eachCell({ includeEmpty: false }, (_cell, c) => {
      // Verbundene Zellen: ExcelJS liefert den Wert der Hauptzelle auch für die übrigen Zellen
      if (isMergedSlave(ws, r, c)) return
      const v = shown(ws, r, c)
      if (v == null || v === '') return
      grid.set(key(r, c), v)
      if (c > cols) cols = c
    })
  })
  return { grid, rows: ws.rowCount, cols }
}

const colName = (c: number): string => {
  let s = ''
  for (let n = c; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

/** Uhrzeit „HH:MM“ aus einer Zeitzelle (Google Sheets: Datum 1899-12-30, Uhrzeit in UTC) oder Text „19:00“ */
export function timeOf(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(11, 16)
  const m = /^(\d{1,2}):(\d{2})/.exec(text(v))
  return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : null
}

/** Text nach dem Doppelpunkt einer Beschriftung („Missionsbauer: Name“) */
const afterColon = (v: unknown) => text(v).replace(/^[^:]*:\s*/, '').trim()

/** Kennzeichen neben „Kontrolle“: kurze Codes; längere Texte sind Hinweise, die in die Spalte gerutscht sind */
const markOf = (s: string) => (s.length <= 3 ? s.toUpperCase() : '')

const STATE = /^(Event Abgeschlossen|Ersatzevent|Event Ausgefallen|Eingetragen)/i
const BANNER = /^(Vorplanung|Es kann sich eingetragen werden)/i
const SUMMARY = /^(Ja|Nein|Später|Reserve|Urlaub|Abgemeldet)\s*:\s*\d+$/i

export function readWeek(ws: Worksheet): StagedWeek {
  const { grid, rows, cols } = gridOf(ws)
  const at = (r: number, c: number) => grid.get(key(r, c))
  const t = (r: number, c: number) => text(at(r, c))
  const find = (test: (s: string) => boolean, maxRow = rows) => {
    for (let r = 1; r <= maxRow; r++) for (let c = 1; c <= cols; c++) if (test(t(r, c))) return { r, c }
    return null
  }
  const origin = (r: number, c: number) => `${ws.name}!${colName(c)}${r}`

  const contact = find(s => /^Ansprechpar/i.test(s), 20)
  const builder = find(s => /^Missionsbauer/i.test(s), 20)
  if (!contact) throw new Error(`Operationen, Blatt „${ws.name}“: „Ansprechpartner:“ nicht gefunden`)
  const lc = contact.c
  // Titel zwei Zeilen über der Karte, Karte direkt über dem Ansprechpartner
  const mapName = t(contact.r - 1, lc).replace(/^Karte:\s*/i, '')
  let title = t(contact.r - 3, lc)
  if (!title || BANNER.test(title)) title = t(contact.r - 2, lc)

  // Datum: erste echte Datumszelle unter „Missionsbauer:“ in den Spalten der Beschriftung
  let date: StagedWeek['date'] = null
  for (let r = (builder?.r ?? contact.r) + 1; r <= contact.r + 4 && !date; r++) {
    for (let c = lc; c <= lc + 2 && !date; c++) {
      const v = at(r, c)
      if (v instanceof Date) date = parseDay(v).day
    }
  }

  let start: string | null = null
  let end: string | null = null
  const time = find(s => s === 'Uhrzeit:', 20)
  if (time) {
    const times = []
    for (let c = time.c + 1; c <= time.c + 4; c++) {
      const v = timeOf(at(time.r, c))
      if (v) times.push(v)
    }
    start = times[0] ?? null
    end = times[1] ?? null
  }

  let state = ''
  for (let r = 1; r <= 20 && !state; r++) for (let c = 1; c <= cols && !state; c++) if (STATE.test(t(r, c))) state = t(r, c)

  /* Slotblöcke */
  const headers: { r: number, c: number }[] = []
  for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++) if (t(r, c) === 'Rolle:') headers.push({ r, c })
  const firstBlockCol = Math.min(...headers.map(h => h.c), cols + 1)

  // Freitext oben (Beförderungen, Gutschrift-Hinweise) und Hinweise unter dem Kopf
  const remarks: string[] = []
  for (let r = 1; r <= 2; r++) {
    for (let c = 1; c <= cols; c++) {
      const v = at(r, c)
      if (typeof v !== 'string') continue
      const s = v.trim()
      if (s.length > 2 && !BANNER.test(s) && !remarks.includes(s)) remarks.push(s)
    }
  }
  // Hinweise unter dem Kopf („Vorzeitig abgebrochen …“), nicht die Teilnahmeübersicht darunter
  for (let r = contact.r + 6; r <= contact.r + 10 && r <= rows; r++) {
    for (let c = 1; c < firstBlockCol - 1; c++) {
      const s = t(r, c)
      if (s.length <= 2 || /^[\d.,]+$/.test(s) || remarks.includes(s) || s.startsWith('Aktuell') || s.startsWith('Flagge') || s.startsWith('Flaggel') || STATE.test(s) || at(r, c) instanceof Date) continue
      if (['Spielername', 'Status', 'Kommentar', 'Teilnahmeübersicht'].includes(s)) continue
      remarks.push(s)
    }
  }

  const slots: StagedWeekSlot[] = []
  headers.sort((a, b) => a.r - b.r || a.c - b.c)
  headers.forEach((h, groupSort) => {
    const group = t(h.r - 1, h.c)
    if (!group || /^X{3,}/i.test(group)) return
    let cBuddy = 0
    let cPlayer = 0
    let cCheck = 0
    for (let c = h.c + 1; c <= h.c + 12; c++) {
      const s = t(h.r, c)
      if (s === 'Rolle:') break
      if (!cBuddy && (s === 'Buddy-Team' || s === 'Team')) cBuddy = c
      if (!cPlayer && s === 'Spieler') cPlayer = c
      if (!cCheck && (s === 'Kontrolle' || s === 'Check')) cCheck = c
    }
    if (!cPlayer) return
    for (let r = h.r + 1; r <= rows; r++) {
      if (t(r, h.c) === 'Rolle:' || t(r + 1, h.c) === 'Rolle:') break
      const role = t(r, h.c)
      if (!role) {
        if (!t(r + 1, h.c)) break
        continue
      }
      const buddy = cBuddy ? Number(at(r, cBuddy)) : Number.NaN
      slots.push({
        group: group.trim(),
        groupSort,
        role,
        buddyTeam: Number.isInteger(buddy) && buddy > 0 && buddy < 100 ? buddy : null,
        player: t(r, cPlayer),
        mark: cCheck ? markOf(t(r, cCheck + 1)) : '',
        origin: origin(r, cPlayer),
      })
    }
  })

  /* Rückmeldungen */
  const responses: StagedWeekResponse[] = []
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      if (t(r, c) !== 'Spielername' || t(r, c + 1) !== 'Status') continue
      const cComment = t(r, c + 2) === 'Kommentar' ? c + 2 : 0
      for (let rr = r + 1; rr <= rows; rr++) {
        const name = t(rr, c)
        if (!name) {
          if (!t(rr + 1, c)) break
          continue
        }
        if (SUMMARY.test(name)) break
        const status = t(rr, c + 1)
        const comment = cComment ? t(rr, cComment) : ''
        responses.push({ name, status, comment: comment === 'x' || comment === 'X' ? '' : comment, origin: origin(rr, c) })
      }
    }
  }

  return {
    sheet: ws.name,
    title,
    mapName,
    date,
    start,
    end,
    contact: afterColon(at(contact.r, contact.c)),
    builder: builder ? afterColon(at(builder.r, builder.c)) : '',
    state,
    remarks,
    slots,
    responses,
    origin: origin(contact.r - 3, lc),
  }
}

export function readWeeklySheets(wb: Workbook): WeeklySheetsData {
  const notes: string[] = []
  const weeks: StagedWeek[] = []
  for (const ws of wb.worksheets) {
    if (!/^\d{2}\s*KW/i.test(ws.name)) {
      notes.push(`Operationen: Blatt „${ws.name}“ ist kein Wochenblatt und wird nicht gelesen`)
      continue
    }
    weeks.push(readWeek(ws))
  }
  return { weeks, notes }
}
