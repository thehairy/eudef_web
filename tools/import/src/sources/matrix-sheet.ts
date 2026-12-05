/**
 * Blatt „Matrix“ der Mitgliederliste: verhängte Vergehen (Stufe 1–3) je Person.
 *
 * Aufbau: Ein Vergehen beginnt mit seinem Namen in Spalte A, darunter die Zeilen „Wer:/Min:/Max:/Dazwischen?:“
 * (Spalte B) mit den Stufen in C/D/E. Danach folgen bis zum nächsten Vergehen die Einträge:
 *   - Spalte B Datum, Spalte C Name (optional mit Strafe in Klammern, z. B. „(E9)“) = Stufe 1;
 *     D/E können dazu eine Stufe 2/3 mit eigenem Datum halten („Name | 29.09.2026“, „24+25.10.2026 Name“).
 *   - Spalte B leer, Stufenzelle mit Datum und Namen („18.07.2025 A/B“) oder Name, Datum, Bemerkung
 *     („A 16.05.25 1x gestrichen …“).
 * Die Vergehen werden in Blattreihenfolge den Vergehen des Demo-Datenbestands zugeordnet (gleiche Anzahl Pflicht).
 */
import type { Workbook } from '../xlsx.ts'
import { shown } from '../xlsx.ts'

export interface MatrixEntry {
  /** Index des Vergehens in Blattreihenfolge */
  offenseIndex: number
  offenseName: string
  stage: 1 | 2 | 3
  /** Name wie im Blatt */
  name: string
  /** ISO-Datum */
  date: string
  note: string
  /** Herkunft, eindeutig je Name: „Matrix!C9#1“ */
  ref: string
}

export interface MatrixSheet {
  offenses: string[]
  entries: MatrixEntry[]
  /** Nicht lesbare Zellen (Adresse und Inhalt) */
  skipped: string[]
}

const text = (v: unknown) => (v == null ? '' : v instanceof Date ? '' : String(v).replace(/\s+/g, ' ').trim())
const iso = (d: Date) => d.toISOString().slice(0, 10)

/** Datum im Text: „18.07.2025“, „16.05.25“, „24+25.10.2026“ (späterer Tag) */
const DATE = /(?:(\d{1,2})\s*\+\s*)?(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})(?!\d)/

export function parseMatrixCell(raw: string, fallbackDate: string | null): { names: string[], date: string, note: string } | null {
  let s = raw.trim()
  if (!s || s === '/') return null
  let date = fallbackDate
  let note = ''
  const m = DATE.exec(s)
  if (m) {
    const y = m[4]!.length === 2 ? 2000 + Number(m[4]) : Number(m[4])
    const day = Math.max(Number(m[2]), m[1] ? Number(m[1]) : 0)
    date = `${y}-${String(Number(m[3])).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const before = s.slice(0, m.index).replace(/[|,;\s]+$/, '').trim()
    const after = s.slice(m.index + m[0].length).replace(/^[|,;\s]+/, '').trim()
    if (before) {
      s = before
      note = after
    }
    else s = after
  }
  if (!date) return null
  const paren = /\(([^)]*)\)/.exec(s)
  if (paren) {
    note = [paren[1]!.trim(), note].filter(Boolean).join(' · ')
    s = s.replace(paren[0], ' ')
  }
  const names = s.split('/').map(n => n.replace(/[|,;]/g, ' ').trim()).filter(Boolean)
  return names.length ? { names, date, note } : null
}

export function readMatrixSheet(wb: Workbook): MatrixSheet | null {
  const ws = wb.getWorksheet('Matrix')
  if (!ws) return null
  const out: MatrixSheet = { offenses: [], entries: [], skipped: [] }
  let current = -1
  let inRecords = false
  for (let r = 4; r <= ws.rowCount; r++) {
    const a = text(shown(ws, r, 1))
    const bRaw = shown(ws, r, 2)
    const b = text(bRaw)
    if (a) {
      out.offenses.push(a)
      current = out.offenses.length - 1
      inRecords = false
    }
    if (current < 0) continue
    if (/^Dazwischen/i.test(b)) {
      inRecords = true
      continue
    }
    if (!inRecords || /^(Wer|Min|Max):/i.test(b)) continue
    const rowDate = bRaw instanceof Date ? iso(bRaw) : null
    for (const [col, stage] of [[3, 1], [4, 2], [5, 3]] as const) {
      const raw = text(shown(ws, r, col))
      if (!raw) continue
      const addr = `${String.fromCharCode(64 + col)}${r}`
      const p = parseMatrixCell(raw, rowDate)
      if (!p) {
        out.skipped.push(`${addr}: ${raw}`)
        continue
      }
      p.names.forEach((name, i) => out.entries.push({
        offenseIndex: current,
        offenseName: out.offenses[current]!,
        stage,
        name,
        date: p.date,
        note: p.note,
        ref: `Matrix!${addr}#${i + 1}`,
      }))
    }
  }
  return out
}
