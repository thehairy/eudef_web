/**
 * Sanktionsmatrix: Blatt „Matrix“ lesen (erfundene Namen) und Stammdaten/Vergehen in MySQL schreiben.
 * Der Datenbank-Teil läuft nur mit IMPORT_TEST_DATABASE_URL.
 */
import ExcelJS from 'exceljs'
import { createDb, schema as s } from '@eudef/db'
import { and, eq, inArray, like } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { MATRIX_IMPORT_BY, readDemoSanctions, writeSanctionData } from '../src/sanctions.ts'
import { parseMatrixCell, readMatrixSheet } from '../src/sources/matrix-sheet.ts'
import { roundTrip } from './fixture.ts'

const STAGES = (who: string[]) => ['Wer:', 'Min:', 'Max:', 'Dazwischen?:'].map((b, i) => [null, b, ...(i === 0 ? who : ['Verwarnung', '/', 'E1'])])

function buildMatrix(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Matrix')
  const rows: unknown[][] = [
    ['Testmatrix'],
    [null, null, 'Strafrahmen'],
    ['Vergehen', null, 'Stufe 1', 'Stufe 2', 'Stufe 3'],
    ['Erstes Vergehen'],
    ...STAGES(['Zeus/Admin', 'Stv KpFhrng', 'KpFhrng']),
    [null, null, '18.07.2025 Alpha/Bravo'],
    ['Zweites Vergehen'],
    ...STAGES(['ZgFhrng', 'Stv KpFhrng', 'KpFhrng']),
    [null, null, 'Alpha 16.05.25 1x gestrichen'],
    [null, new Date(Date.UTC(2026, 10, 10)), 'Charlie (E9)', '24+25.10.2026 Charlie'],
    [null, new Date(Date.UTC(2026, 8, 29)), 'Ehemalig', 'Bravo | 30.09.2026'],
  ]
  rows.forEach((r, i) => r.forEach((v, j) => {
    if (v != null) ws.getCell(i + 1, j + 1).value = v as ExcelJS.CellValue
  }))
  return wb
}

const DEMO = JSON.stringify({
  mxLevels: [{ key: 'tkpf', name: 'Test-Führung', lv: 4 }, { key: 'tzeus', name: 'Test-Zeus', lv: 2 }],
  mxPen: [{ code: 'VW', name: 'Verwarnung', fx: 'none' }, { code: 'E1', name: 'Abzug Eventzeit', fx: 'hE' }, { code: 'E9', name: 'Sperrung einzelner Rollen', fx: 'roles' }],
  mxOff: [
    { id: 'itest1', name: 'ImportTest Vergehen 1', st: [{ who: 'tzeus', min: 'Verwarnung', max: 'E1', mid: '/', allow: ['VW', 'E1'], auto: [] }, { who: 'tkpf', min: 'E1', max: 'E1', mid: '/', allow: ['E1'], auto: [] }, { who: 'tkpf', min: '/', max: '/', mid: '/', allow: [], auto: [] }] },
    { id: 'itest2', name: 'ImportTest Vergehen 2', auto: 'man', st: [{ who: 'tkpf', min: 'E1 ½', max: 'E1 ½', mid: '/', allow: ['E1'], auto: [{ code: 'E1', frac: 0.5 }] }, { who: 'unbekannt', min: '', max: '', mid: '', allow: ['XX'], auto: [] }] },
  ],
  mxCfg: { pts: [1, 2, 3], limit: 5, decayDays: 365, stageDays: 365, esc: 2 },
  sancRules: { stages: [{ n: 1, h: 2, days: 30 }], role: { block: true, blockDays: 30, down: false, downDays: 30, downMode: 'step', scope: 'role' } },
  absAlert: { streak: 3, count: 5, months: 6, types: ['HAUPTEVENT', 'OFFDUTY'] },
  lbRules: { 'ImportTest Laufbahn': { minRank: '', einH: 60, einA: '', ausH: 4, ausA: '0', days: 90 }, 'Fehlt': { minRank: 'X', einH: 1, einA: '', ausH: 0, ausA: '', days: 0 } },
})

describe('Blatt „Matrix“', () => {
  it('liest Datum, Namen und Bemerkung aus Stufenzellen', () => {
    expect(parseMatrixCell('18.07.2025 Alpha/Bravo', null)).toEqual({ names: ['Alpha', 'Bravo'], date: '2025-07-18', note: '' })
    expect(parseMatrixCell('Alpha 16.05.25 1x gestrichen', null)).toEqual({ names: ['Alpha'], date: '2025-05-16', note: '1x gestrichen' })
    expect(parseMatrixCell('24+25.10.2026 Charlie', null)?.date).toBe('2026-10-25')
    expect(parseMatrixCell('Bravo | 30.09.2026', null)).toEqual({ names: ['Bravo'], date: '2026-09-30', note: '' })
    expect(parseMatrixCell('Charlie (E9)', '2026-11-10')).toEqual({ names: ['Charlie'], date: '2026-11-10', note: 'E9' })
    expect(parseMatrixCell('Charlie', null)).toBeNull()
    expect(parseMatrixCell('/', '2026-01-01')).toBeNull()
  })

  it('ordnet Einträge Vergehen und Stufen zu', async () => {
    const m = readMatrixSheet(await roundTrip(buildMatrix()))!
    expect(m.offenses).toEqual(['Erstes Vergehen', 'Zweites Vergehen'])
    expect(m.skipped).toEqual([])
    expect(m.entries.map(e => [e.offenseIndex, e.stage, e.name, e.date, e.ref])).toEqual([
      [0, 1, 'Alpha', '2025-07-18', 'Matrix!C9#1'],
      [0, 1, 'Bravo', '2025-07-18', 'Matrix!C9#2'],
      [1, 1, 'Alpha', '2025-05-16', 'Matrix!C15#1'],
      [1, 1, 'Charlie', '2026-11-10', 'Matrix!C16#1'],
      [1, 2, 'Charlie', '2026-10-25', 'Matrix!D16#1'],
      [1, 1, 'Ehemalig', '2026-09-29', 'Matrix!C17#1'],
      [1, 2, 'Bravo', '2026-09-30', 'Matrix!D17#1'],
    ])
  })

  it('liest die Demo-Stammdaten mit Einstellungen in Portal-Form', () => {
    const d = readDemoSanctions(DEMO)!
    expect(d.offenses[1]!.autoSource).toBe('drill_absence')
    expect(d.settings.mxCfg).toMatchObject({ points: [1, 2, 3], escalation: 2 })
    expect(d.settings.sancRules).toMatchObject({ stages: [{ n: 1, hours: 2, days: 30 }] })
    expect(d.settings.absAlert).toMatchObject({ types: ['main_event', 'off_duty'] })
    expect(d.careerRules[0]).toMatchObject({ career: 'ImportTest Laufbahn', minRank: null, operationHours: 60, operationArea: null, trainingArea: 0, serviceDays: 90 })
  })
})

const url = process.env.IMPORT_TEST_DATABASE_URL

describe.skipIf(!url)('Sanktionen in MySQL', async () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 2 })
  const names = ['ImpSankAlpha', 'ImpSankBravo', 'ImpSankCharlie']
  const aliases = { Alpha: 'ImpSankAlpha', Bravo: 'ImpSankBravo', Charlie: 'ImpSankCharlie' }
  let sheet = readMatrixSheet(await roundTrip(buildMatrix()))!

  afterAll(async () => {
    await db.delete(s.member).where(inArray(s.member.callsign, names))
    await db.delete(s.offense).where(like(s.offense.key, 'itest%'))
    await db.delete(s.penalty).where(inArray(s.penalty.code, ['VW', 'E1', 'E9']))
    await db.delete(s.sanctionLevel).where(inArray(s.sanctionLevel.key, ['tkpf', 'tzeus']))
    await db.delete(s.career).where(eq(s.career.name, 'ImportTest Laufbahn'))
    await db.delete(s.auditLog).where(eq(s.auditLog.action, 'sanctions.rules.save'))
    await db.delete(s.setting).where(inArray(s.setting.key, ['mxCfg', 'sancRules', 'absAlert']))
    await pool.end()
  })

  it('schreibt Stammdaten, Wechselregel und Vergehen; Unbekannte nur gemeldet', async () => {
    for (const callsign of names) await db.insert(s.member).values({ callsign })
    await db.insert(s.career).values({ name: 'ImportTest Laufbahn' })
    const r = await writeSanctionData(db, DEMO, sheet, { aliases })
    expect(r.masterWritten).toBe(true)
    expect(r.unknownNames).toEqual(['Ehemalig'])
    expect(r.counts).toMatchObject({ 'Vergehen': 2, 'Stufen': 5, 'Wechselregeln': 1, 'Vergehen (Matrix)': 6 })
    expect(r.warnings.some(w => w.includes('Ebene „unbekannt“'))).toBe(true)
    expect(r.warnings.some(w => w.includes('Strafe XX'))).toBe(true)
    expect(r.warnings.some(w => w.includes('Laufbahn „Fehlt“'))).toBe(true)

    const [off2] = await db.select().from(s.offense).where(eq(s.offense.key, 'itest2'))
    expect(off2!.autoSource).toBe('drill_absence')
    const pens = await db.select().from(s.offenseStagePenalty).where(and(eq(s.offenseStagePenalty.offenseId, off2!.id), eq(s.offenseStagePenalty.stage, 1)))
    expect(pens).toHaveLength(1)
    expect(pens[0]).toMatchObject({ automatic: true, params: { frac: 0.5 } })
    const [cfg] = await db.select().from(s.setting).where(eq(s.setting.key, 'absAlert'))
    expect(cfg!.value).toMatchObject({ types: ['main_event', 'off_duty'] })
    const [career] = await db.select().from(s.career).where(eq(s.career.name, 'ImportTest Laufbahn'))
    const [rule] = await db.select().from(s.careerRule).where(eq(s.careerRule.careerId, career!.id))
    expect(rule).toMatchObject({ operationHours: 60, operationAreaId: null, trainingHours: 4, serviceDays: 90 })

    const recs = await db.select().from(s.offenseRecord).where(like(s.offenseRecord.importRef, 'Matrix!%'))
    expect(recs).toHaveLength(6)
    expect(recs.every(x => x.imported && x.byName === MATRIX_IMPORT_BY)).toBe(true)
    expect(recs.find(x => x.importRef === 'Matrix!C16#1')!.reason).toContain('E9 – Sperrung einzelner Rollen')
    // Stufe-1-Einträge von 2025 sind nach 365 Tagen abgebaut
    expect(recs.find(x => x.importRef === 'Matrix!C9#2')!.decayedAt).not.toBeNull()
    expect(recs.find(x => x.importRef === 'Matrix!D17#1')!.decayedAt).toBeNull()
  })

  it('ersetzt bei Wiederholung, entfernt Weggefallenes und schützt Portal-Änderungen', async () => {
    const [rec] = await db.select().from(s.offenseRecord).where(eq(s.offenseRecord.importRef, 'Matrix!C16#1'))
    await db.update(s.offenseRecord).set({ revokedAt: new Date() }).where(eq(s.offenseRecord.id, rec!.id))
    await db.insert(s.auditLog).values({ actorId: (await db.select().from(s.member).where(eq(s.member.callsign, names[0]!)))[0]!.id, action: 'sanctions.rules.save', entity: 'sanction' })
    await db.update(s.offense).set({ name: 'Im Portal geändert' }).where(eq(s.offense.key, 'itest1'))
    sheet = { ...sheet, entries: sheet.entries.filter(e => e.ref !== 'Matrix!C9#1') }

    const r = await writeSanctionData(db, DEMO, sheet, { aliases })
    expect(r.masterWritten).toBe(false)
    expect(r.warnings[0]).toContain('--force-sanctions')
    expect((await db.select().from(s.offense).where(eq(s.offense.key, 'itest1')))[0]!.name).toBe('Im Portal geändert')
    const recs = await db.select().from(s.offenseRecord).where(like(s.offenseRecord.importRef, 'Matrix!%'))
    expect(recs).toHaveLength(5)
    expect(recs.find(x => x.importRef === 'Matrix!C16#1')!.revokedAt).not.toBeNull()

    const forced = await writeSanctionData(db, DEMO, sheet, { aliases, force: true })
    expect(forced.masterWritten).toBe(true)
    expect((await db.select().from(s.offense).where(eq(s.offense.key, 'itest1')))[0]!.name).toBe('ImportTest Vergehen 1')
  })
})
