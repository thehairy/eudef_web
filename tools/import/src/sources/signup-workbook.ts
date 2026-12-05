import { text } from '../parse.ts'
import type { SignupWorkbookData, StagedRosterUnit, StagedSlotName } from '../staging.ts'
import { isMergedSlave, shown } from '../xlsx.ts'
import type { Workbook, Worksheet } from '../xlsx.ts'

/**
 * Leser für „Missionsanmeldung_OEs“. Nur für den Abgleich im Bericht, geschrieben wird daraus nichts:
 * Organisation und Rollenkatalog kommen aus dem Demo-Datenbestand (Demo vor Sheets für Stammdaten).
 * - „OEs“: Blöcke „n. Organisationseinheit …“ bzw. „Reserve“, darunter Leitung (Bezeichnung | Rang | Name) und Mitglieder (Rang | – | Name)
 * - „Slotbezeichnung“: Slotname | Trainingsbereich | Standard Stufe | Spaltenindex | Hinweise
 * - „Daten Liste 2.0“: Namen der Live-Mitgliederliste (Spalte „Name“)
 */

const addr = (ws: Worksheet, r: number, c: number) => `${ws.name}!${ws.getCell(r, c).address}`

function readUnits(ws: Worksheet): StagedRosterUnit[] {
  const t = (r: number, c: number) => text(shown(ws, r, c))
  const units: StagedRosterUnit[] = []
  for (let r = 1; r <= Math.min(ws.rowCount, 200); r++) {
    for (let c = 1; c <= Math.min(ws.columnCount, 40); c++) {
      const head = t(r, c)
      if (!/Organisationseinheit|^Reserve$/.test(head) || isMergedSlave(ws, r, c)) continue
      const lead = t(r + 1, c + 2)
      const members: string[] = []
      let empty = 0
      for (let rr = r + 2; rr <= ws.rowCount && empty < 2; rr++) {
        if (/Organisationseinheit|^Reserve$/.test(t(rr, c))) break
        const name = t(rr, c + 2)
        if (!name) {
          if (!t(rr, c)) empty++
          continue
        }
        empty = 0
        members.push(name)
      }
      units.push({ name: head, lead, members, origin: addr(ws, r, c) })
    }
  }
  return units
}

function readSlotNames(ws: Worksheet): StagedSlotName[] {
  const t = (r: number, c: number) => text(shown(ws, r, c))
  if (t(1, 1) !== 'Slotname') throw new Error('Missionsanmeldung, „Slotbezeichnung“: Kopfzelle „Slotname“ fehlt in A1')
  const out: StagedSlotName[] = []
  for (let r = 2; r <= ws.rowCount; r++) {
    const role = t(r, 1)
    if (!role) continue
    out.push({ role, area: t(r, 2), hint: t(r, 5), origin: addr(ws, r, 1) })
  }
  return out
}

function readLiveMembers(ws: Worksheet): string[] {
  for (let r = 1; r <= 30; r++) {
    if (text(shown(ws, r, 1)) !== 'Name') continue
    const names: string[] = []
    for (let rr = r + 1; rr <= ws.rowCount; rr++) {
      const n = text(shown(ws, rr, 1))
      if (n) names.push(n)
    }
    return names
  }
  return []
}

export function readSignupWorkbook(wb: Workbook): SignupWorkbookData {
  const notes: string[] = []
  const sheet = (name: string) => {
    const ws = wb.getWorksheet(name)
    if (!ws) notes.push(`Missionsanmeldung: Blatt „${name}“ fehlt, Abgleich übersprungen`)
    return ws
  }
  const oes = sheet('OEs')
  const slots = sheet('Slotbezeichnung')
  const live = sheet('Daten Liste 2.0')
  return {
    units: oes ? readUnits(oes) : [],
    slotNames: slots ? readSlotNames(slots) : [],
    liveMembers: live ? readLiveMembers(live) : [],
    notes,
  }
}
