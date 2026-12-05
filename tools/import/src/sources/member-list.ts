import { cleanRankName, eventTypeFromTitle, inferYear, isCancelledTitle, parseDay, parseNumber, parseOperationHeader, parseUnlockCode, splitNames, text } from '../parse.ts'
import type { Day } from '../parse.ts'
import type { MemberListData, SheetTransferFactors, StagedLegacyHours, StagedMember, StagedOperation, StagedTraining, StagedUnlock, StagedUnlockCheck, StagedUnlockLog, StagedUnlockRule } from '../staging.ts'
import { formulaToRules, normalizeFormula } from '../unlock-formula.ts'
import { cell, input, requireSheet, shown } from '../xlsx.ts'
import type { CellInfo, Workbook, Worksheet } from '../xlsx.ts'

/**
 * Leser für „Mitgliederliste EuDef“ (xlsx-Export der Originaldatei).
 * Blätter: Liste 2.0, STTool, OPs 24, Ausbildungen 24, Rollen, Rollen CL; aus „Ausg. Spieler“ nur die Namen.
 * Spalten werden über Kopfzellen gefunden, nicht über feste Buchstaben.
 */

const lastRow = (ws: Worksheet) => ws.actualRowCount > 0 ? ws.rowCount : 0
const lastCol = (ws: Worksheet) => ws.columnCount

/** Erste Zeile, in der Spalte `col` den Text `label` zeigt */
function findRow(ws: Worksheet, col: number, label: string, from = 1, to = 60): number {
  for (let r = from; r <= Math.min(to, lastRow(ws)); r++) if (text(shown(ws, r, col)) === label) return r
  throw new Error(`${ws.name}: Kopfzelle „${label}“ in Spalte ${col} nicht gefunden`)
}

/** Erste Spalte in Zeile `row`, die `label` zeigt */
function findCol(ws: Worksheet, row: number, label: string, from = 1): number {
  for (let c = from; c <= lastCol(ws); c++) if (text(shown(ws, row, c)) === label) return c
  throw new Error(`${ws.name}: Kopfzelle „${label}“ in Zeile ${row} nicht gefunden`)
}

/** Zeilen mit Name in Spalte A unterhalb der Kopfzeile (Formelergebnis zählt, die Namen kommen aus „Liste 2.0“) */
function* nameRows(ws: Worksheet, headerRow: number): Generator<{ row: number, name: string }> {
  for (let r = headerRow + 1; r <= lastRow(ws); r++) {
    const name = text(shown(ws, r, 1))
    if (name) yield { row: r, name }
  }
}

/** Bezeichnungen in einer Beschriftungsspalte („Dauer:“, „Zeus:“ …) → Zeilennummer */
function labelRows(ws: Worksheet, col: number, to: number): Map<string, number> {
  const map = new Map<string, number>()
  for (let r = 1; r < to; r++) {
    const t = text(shown(ws, r, col)).replace(/:$/, '')
    if (t && !map.has(t)) map.set(t, r)
  }
  return map
}

function readMembers(wb: Workbook): StagedMember[] {
  const ws = requireSheet(wb, 'Liste 2.0')
  const header = findRow(ws, 1, 'Name')
  const cAff = findCol(ws, header, 'Zugehörigkeit')
  const cRank = findCol(ws, header, 'Akt. Rang')
  const cActive = findCol(ws, header, 'Zuletzt Aktiv (Hauptevent)')
  const cRemark = findCol(ws, header, 'Bemerkungen')
  const cPromo = findCol(ws, header, 'Letzte Beförderung')
  // Bereichsblöcke: Bereichsname zwei Zeilen über der Kopfzeile, darunter Gesamtzeit und Ausbildungszeit
  const areaRow = header - 2
  const hourCols: { area: string, total: number, training: number }[] = []
  for (let c = 1; c <= lastCol(ws); c++) {
    if (text(shown(ws, header, c)) !== 'Gesamtzeit') continue
    hourCols.push({ area: text(shown(ws, areaRow, c)), total: c, training: c + 1 })
  }

  const members: StagedMember[] = []
  for (const { row, name } of nameRows(ws, header)) {
    const promo = parseDay(input(ws, row, cPromo))
    const promoRaw = text(input(ws, row, cPromo))
    const checkHours: StagedMember['checkHours'] = {}
    for (const h of hourCols) checkHours[h.area] = { total: parseNumber(shown(ws, row, h.total)), training: parseNumber(shown(ws, row, h.training)) }
    members.push({
      name,
      origin: `Liste 2.0!A${row}`,
      affiliation: text(input(ws, row, cAff)),
      rank: cleanRankName(text(input(ws, row, cRank))),
      lastActiveOn: parseDay(input(ws, row, cActive)).day,
      lastPromotionOn: promo.day,
      lastPromotionRaw: promo.imprecise ? promoRaw : null,
      remark: text(input(ws, row, cRemark)),
      checkHours,
    })
  }
  return members
}

function readLegacyHours(wb: Workbook, notes: string[]): StagedLegacyHours[] {
  const ws = requireSheet(wb, 'STTool')
  const header = findRow(ws, 1, 'Name')
  const areaRow = header - 2
  // Je Bereich ein Block aus drei Spalten: Extra, Gesamtzeit, Ausbildungszeit. „Extra“ ist die Spalte ohne Zeit-Kopf.
  const extraCols: { area: string, col: number }[] = []
  for (let c = 2; c <= lastCol(ws); c++) {
    const area = text(shown(ws, areaRow, c))
    if (!area || extraCols.some(x => x.area === area)) continue
    for (let k = c; k < c + 3; k++) {
      const h = text(shown(ws, header, k))
      if (h !== 'Gesamtzeit' && h !== 'Ausbildungszeit') {
        extraCols.push({ area, col: k })
        break
      }
    }
  }
  const out: StagedLegacyHours[] = []
  let formulas = 0
  for (const { row, name } of nameRows(ws, header)) {
    for (const x of extraCols) {
      const c = cell(ws, row, x.col)
      if (c.isFormula) {
        formulas++
        continue
      }
      const hours = parseNumber(c.input)
      if (hours) out.push({ name, area: x.area, hours, origin: `STTool!${c.address}` })
    }
  }
  if (formulas) notes.push(`STTool: ${formulas} „Extra“-Zellen sind Formeln mit Zellbezug und wurden nicht übernommen.`)
  return out
}

/**
 * Weitergabe-Faktoren im Kopf von „Liste 2.0“: V3 „Faktor ZgFhrng.“, Z3 „Faktor GrpFhrng.“, AT3 „Faktor Kern-Infanterie“.
 * Zuerst die bekannte Zelle, sonst die Zahl neben bzw. unter der Beschriftung (falls Spalten verschoben wurden).
 */
function readTransferFactors(wb: Workbook, notes: string[]): SheetTransferFactors {
  const ws = requireSheet(wb, 'Liste 2.0')
  const header = findRow(ws, 1, 'Name')
  const find = (address: string, label: RegExp): number | null => {
    const fixed = ws.getCell(address)
    const atFixed = parseNumber(shown(ws, Number(fixed.row), Number(fixed.col)))
    if (atFixed != null) return atFixed
    for (let r = 1; r < header; r++) {
      for (let c = 1; c <= lastCol(ws); c++) {
        if (!label.test(text(shown(ws, r, c)))) continue
        const near = [shown(ws, r, c + 1), shown(ws, r + 1, c)].map(parseNumber).find(v => v != null)
        if (near != null) return near
      }
    }
    notes.push(`Liste 2.0: Weitergabe-Faktor „${label.source}“ nicht gefunden (erwartet in ${address}); es gilt der Wert der Demo.`)
    return null
  }
  return {
    zgfToFhr: find('V3', /Faktor\s*ZgF/i),
    fhrToZgf: find('Z3', /Faktor\s*GrpF/i),
    msuppToKi: find('AT3', /Faktor\s*Kern/i),
  }
}

/** Kommentar (Notiz) einer Zelle als Text */
function noteOf(ws: Worksheet, row: number, col: number): string {
  const n = ws.getCell(row, col).note as unknown
  if (!n) return ''
  if (typeof n === 'string') return n.trim()
  const texts = (n as { texts?: { text: string }[] }).texts
  return texts ? texts.map(t => t.text).join('').trim() : ''
}

function readOperations(wb: Workbook, notes: string[]): StagedOperation[] {
  const ws = requireSheet(wb, 'OPs 24')
  const header = findRow(ws, 1, 'Name')
  const labelCol = findCol(ws, 2, 'Name:')
  const labels = labelRows(ws, labelCol, header)
  const titleRow = labels.get('Name')!
  const need = (l: string) => {
    const r = labels.get(l)
    if (!r) throw new Error(`OPs 24: Beschriftung „${l}:“ fehlt`)
    return r
  }
  const rDuration = need('Dauer')
  const rZeus = need('Zeus')
  const rMap = need('Karte')

  const byKey = new Map<string, StagedOperation>()
  const order: StagedOperation[] = []
  let newer: Day | null = null
  const skipped: string[] = []
  const cancelledKept: string[] = []

  for (let c = labelCol + 1; c <= lastCol(ws); c++) {
    if (text(shown(ws, header, c)) !== 'Teilnahme') continue
    const head = parseOperationHeader(input(ws, titleRow, c))
    if (!head) continue // Kopiervorlage, leere Spalten
    const date = inferYear(head, newer)
    if (!date) {
      skipped.push(`${ws.getCell(titleRow, c).address}: Datum nicht lesbar`)
      continue
    }
    newer = date
    const roleCol = c + 1
    const participations = []
    for (const { row, name } of nameRows(ws, header)) {
      const role = text(input(ws, row, roleCol))
      if (!role) continue
      const areaCell = cell(ws, row, c)
      // Leere Bereichszelle (Formel entfernt): Teilnahme zählt in den Sheets nicht, Grund steht meist als Kommentar daneben
      const uncredited = !areaCell.formula && areaCell.shown == null
        ? { origin: `OPs 24!${areaCell.address}`, comment: [noteOf(ws, row, c), noteOf(ws, row, roleCol)].filter(Boolean).join(' / ') }
        : undefined
      participations.push({ name, role, origin: `OPs 24!${ws.getCell(row, roleCol).address}`, sheetArea: text(areaCell.shown) || null, ...(uncredited ? { uncredited } : {}) })
    }
    const origin = `OPs 24!${ws.getCell(titleRow, c).address}`
    // Abgebrochene Einsätze („Ausgefallen …“) mit Teilnehmern zählen wie in den Sheets (Entscheidung 05.12.2026:
    // alle Einsätze in OPs 24 werden gezählt, z. B. Kern-Infanterie-Zeit als Entschädigung bei Serverproblemen)
    if (participations.length === 0) {
      skipped.push(`${origin} ${date} „${head.title}“: ${isCancelledTitle(head.title) ? 'ausgefallen, ' : ''}keine Teilnehmer`)
      continue
    }
    if (isCancelledTitle(head.title)) cancelledKept.push(`${origin} ${date} „${head.title}“ (${participations.length} Teilnahmen)`)
    const key = `${date}|${head.title.toLowerCase()}`
    const existing = byKey.get(key)
    if (existing) {
      // Doppelte Einsatzspalte: gleiche Teilnahmen zusammenführen
      existing.origins.push(origin)
      for (const p of participations) if (!existing.participations.some(e => e.name === p.name)) existing.participations.push(p)
      continue
    }
    const op: StagedOperation = {
      key,
      title: head.title,
      date,
      type: eventTypeFromTitle(head.title),
      mapName: text(input(ws, rMap, c)),
      durationHours: parseNumber(input(ws, rDuration, c)),
      zeus: splitNames(input(ws, rZeus, c)),
      origins: [origin],
      participations,
    }
    byKey.set(key, op)
    order.push(op)
  }
  if (cancelledKept.length) notes.push(`OPs 24: ${cancelledKept.length} abgebrochene Einsätze werden wie in den Sheets gezählt:\n${cancelledKept.map(s => `  - ${s}`).join('\n')}`)
  if (skipped.length) notes.push(`OPs 24: ${skipped.length} Spalten ohne Einsatz übersprungen:\n${skipped.map(s => `  - ${s}`).join('\n')}`)
  const merged = order.filter(o => o.origins.length > 1)
  if (merged.length) notes.push(`OPs 24: ${merged.length} doppelte Einsatzspalten zusammengeführt (gleiches Datum und gleicher Titel):\n${merged.map(o => `  - ${o.date} „${o.title}“ (${o.origins.join(', ')})`).join('\n')}`)
  return order.reverse() // alt → neu
}

function readTrainings(wb: Workbook): StagedTraining[] {
  const ws = requireSheet(wb, 'Ausbildungen 24')
  const header = findRow(ws, 1, 'Name')
  let labelCol = 0
  for (let r = 1; r < header && !labelCol; r++) {
    for (let c = 1; c <= lastCol(ws); c++) {
      if (text(shown(ws, r, c)) === 'Name:') {
        labelCol = c
        break
      }
    }
  }
  if (!labelCol) throw new Error('Ausbildungen 24: Beschriftung „Name:“ fehlt')
  const labels = labelRows(ws, labelCol, header)
  const need = (l: string) => {
    const r = labels.get(l)
    if (!r) throw new Error(`Ausbildungen 24: Beschriftung „${l}:“ fehlt`)
    return r
  }
  const rTitle = need('Name')
  const rDuration = need('Dauer')
  const rTrainer = need('Ausbilder')
  const rArea = need('Bereich')

  const out: StagedTraining[] = []
  for (let c = labelCol + 1; c <= lastCol(ws); c++) {
    const title = text(input(ws, rTitle, c))
    if (!title) continue
    const participants = []
    for (const { row, name } of nameRows(ws, header)) {
      if (text(input(ws, row, c)).toUpperCase() === 'X') participants.push({ name, origin: `Ausbildungen 24!${ws.getCell(row, c).address}` })
    }
    out.push({
      title,
      area: text(input(ws, rArea, c)),
      hours: parseNumber(input(ws, rDuration, c)) ?? 0,
      trainers: splitNames(input(ws, rTrainer, c)),
      participants,
      origin: `Ausbildungen 24!${ws.getCell(rTitle, c).address}`,
    })
  }
  return out
}

/**
 * Matrix „Rollen“: Handeinträge werden Freigaben. Formelzellen leiten eine Freigabe aus einer anderen Spalte ab;
 * jede Spalte hat dafür eine Formel, die zur bedingten Freigabe (Regel) wird und im Portal live gilt.
 * Passt eine Spaltenformel nicht ins Regelmuster, wird ersatzweise ihr Ergebnis als feste Freigabe übernommen.
 */
function readUnlocks(wb: Workbook, notes: string[]): Pick<MemberListData, 'unlocks' | 'unlockRules' | 'unlockChecks'> {
  const ws = requireSheet(wb, 'Rollen')
  const header = findRow(ws, 1, 'Spieler/Rolle')
  const roles: { col: number, letter: string, name: string }[] = []
  for (let c = 2; c <= lastCol(ws); c++) {
    const name = text(shown(ws, header, c))
    if (name) roles.push({ col: c, letter: ws.getColumn(c).letter, name })
  }
  const roleOfLetter = new Map(roles.map(r => [r.letter, r.name]))
  const unlocks: StagedUnlock[] = []
  const unknownCodes = new Set<string>()
  const formulaCells: { name: string, role: { col: number, letter: string, name: string }, row: number, info: CellInfo }[] = []
  for (const { row, name } of nameRows(ws, header)) {
    for (const r of roles) {
      const c = cell(ws, row, r.col)
      if (c.isFormula) {
        formulaCells.push({ name, role: r, row, info: c })
        continue
      }
      const raw = text(c.input)
      if (!raw) continue
      const code = parseUnlockCode(raw)
      if (!code) {
        unknownCodes.add(`${c.address}: „${raw}“`)
        continue
      }
      unlocks.push({ name, role: r.name, level: code.level, source: code.source, derived: false, origin: `Rollen!${c.address}` })
    }
  }

  // Eine Formel je Spalte → Regeln
  const byCol = new Map<number, typeof formulaCells>()
  for (const f of formulaCells) byCol.set(f.role.col, [...(byCol.get(f.role.col) ?? []), f])
  const unlockRules: StagedUnlockRule[] = []
  const unlockChecks: StagedUnlockCheck[] = []
  const fallback: string[] = []
  for (const [, cells] of byCol) {
    const first = cells[0]!
    const forms = new Set(cells.map(f => normalizeFormula(f.info.formula ?? '', f.row)))
    const rules = forms.size === 1 ? formulaToRules(first.info.formula ?? '', first.row) : null
    const ok = rules?.every(r => roleOfLetter.has(r.ifCol)) ?? false
    if (rules && ok) {
      for (const r of rules) {
        unlockRules.push({ ifRole: roleOfLetter.get(r.ifCol)!, ifLevels: r.ifLevels, thenRole: first.role.name, thenLevel: r.thenLevel, origin: `Rollen!${first.info.address}` })
      }
      for (const f of cells) {
        const raw = text(f.info.shown)
        unlockChecks.push({ name: f.name, role: f.role.name, expected: raw ? parseUnlockCode(raw)?.level ?? null : null, origin: `Rollen!${f.info.address}` })
      }
      continue
    }
    fallback.push(`${first.role.name} (${first.role.letter}): ${[...forms].slice(0, 2).map(x => `=${x}`).join(' | ')}`)
    for (const f of cells) {
      const raw = text(f.info.shown)
      if (!raw) continue
      const code = parseUnlockCode(raw)
      if (!code) {
        unknownCodes.add(`${f.info.address}: „${raw}“`)
        continue
      }
      unlocks.push({ name: f.name, role: f.role.name, level: code.level, source: code.source, derived: true, origin: `Rollen!${f.info.address}` })
    }
  }
  if (fallback.length) notes.push(`Rollen: Formeln dieser Spalten passen nicht ins Regelmuster, ihr Ergebnis wurde als feste Freigabe übernommen:\n${fallback.map(s => `  - ${s}`).join('\n')}`)
  if (unknownCodes.size) notes.push(`Rollen: unbekannte Freigabe-Codes übersprungen:\n${[...unknownCodes].map(s => `  - ${s}`).join('\n')}`)
  return { unlocks, unlockRules, unlockChecks }
}

function readUnlockLog(wb: Workbook): StagedUnlockLog[] {
  const ws = requireSheet(wb, 'Rollen CL')
  const header = findRow(ws, 1, 'Name')
  const col = (l: string) => findCol(ws, header, l)
  const cHow = col('Wie')
  const cWhat = col('Was')
  const cArea = col('Bereich')
  const cRole = col('Rolle (opt.)')
  const cDiscord = col('Discord?')
  const cDate = col('Datum')
  const out: StagedUnlockLog[] = []
  for (let r = header + 1; r <= lastRow(ws); r++) {
    const name = text(input(ws, r, 1))
    if (!name) continue
    const discord = input(ws, r, cDiscord)
    out.push({
      name,
      how: text(input(ws, r, cHow)),
      what: text(input(ws, r, cWhat)),
      area: text(input(ws, r, cArea)),
      role: text(input(ws, r, cRole)),
      discord: typeof discord === 'boolean' ? discord : null,
      date: parseDay(input(ws, r, cDate)).day,
      origin: `Rollen CL!A${r}`,
    })
  }
  return out
}

function readFormerNames(wb: Workbook): string[] {
  const ws = wb.getWorksheet('Ausg. Spieler')
  if (!ws) return []
  const header = findRow(ws, 1, 'Name')
  return [...nameRows(ws, header)].map(x => x.name)
}

export function readMemberList(wb: Workbook): MemberListData {
  const notes: string[] = []
  return {
    members: readMembers(wb),
    legacyHours: readLegacyHours(wb, notes),
    operations: readOperations(wb, notes),
    trainings: readTrainings(wb),
    ...readUnlocks(wb, notes),
    unlockLog: readUnlockLog(wb),
    transferFactors: readTransferFactors(wb, notes),
    formerNames: readFormerNames(wb),
    notes,
  }
}
