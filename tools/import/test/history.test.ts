import { describe, expect, it } from 'vitest'
import { mapRecord } from '../src/records.ts'
import { isBlocking, renderReport } from '../src/report.ts'
import { markKind, titleScore } from '../src/resolve-history.ts'
import { buildPlan, FORMER_MEMBER } from '../src/resolve.ts'
import { readDemo } from '../src/sources/demo.ts'
import { readMemberList } from '../src/sources/member-list.ts'
import { readPersonnelFiles } from '../src/sources/personnel-files.ts'
import { readSignupWorkbook } from '../src/sources/signup-workbook.ts'
import { readWeeklySheets, timeOf } from '../src/sources/weekly-sheets.ts'
import type { StagedRecord } from '../src/staging.ts'
import { ALIASES, buildMemberList, buildPersonnelFiles, buildSignupWorkbook, buildWeeklySheets, DEMO_HTML, roundTrip } from './fixture.ts'

const rec = (r: Partial<StagedRecord>): StagedRecord => ({ date: '2025-01-01', action: '', text: '', target: '', by: '', comment: '', penalty: '', origin: 'x!A2', ...r })
const careers = new Set(['Mannschaft', 'Reservist', 'Gruppenführung'])

describe('Akteneinträge → Dienstakte', () => {
  it('formuliert Einträge wie die Demo', () => {
    expect(mapRecord(rec({ text: 'Eintritt' }), careers)).toMatchObject({ kind: 'EINTRITT', text: 'Eintritt', comment: null })
    expect(mapRecord(rec({ action: 'Beförderung', text: 'zum', target: 'Jäger', comment: 'TrpFhr DP' }), careers)).toMatchObject({ kind: 'BEFÖRDERUNG', text: 'Beförderung zum Jäger', comment: 'TrpFhr DP' })
    expect(mapRecord(rec({ action: 'Degradierung', text: 'zum', target: 'Gefreiter' }), careers).text).toBe('Degradierung zum Gefreiter')
    expect(mapRecord(rec({ action: 'Laufbahn', text: 'wechsel in die Laufbahn', target: 'Gruppenführung' }), careers)).toMatchObject({ kind: 'LAUFBAHN', text: 'Wechsel in die Laufbahn Gruppenführung' })
    expect(mapRecord(rec({ action: 'Laufbahn', text: 'verlässt die Laufbahn', target: 'Zugführer' }), careers).text).toBe('Verlässt die Laufbahn Zugführer')
    expect(mapRecord(rec({ action: 'Dienstposten', text: 'Bestellt zum', target: 'Ausbilder' }), careers)).toMatchObject({ kind: 'DIENSTPOSTEN', text: 'Bestellt zum Ausbilder' })
    expect(mapRecord(rec({ action: 'Dienstposten', text: 'Verlässt', target: 'Ausbilder' }), careers).text).toBe('Verlässt den Dienstposten Ausbilder')
  })

  it('führt „Bestellt zum Reservist“ als Laufbahnwechsel', () => {
    expect(mapRecord(rec({ action: 'Dienstposten', text: 'Bestellt zum', target: 'Reservist' }), careers)).toMatchObject({ kind: 'LAUFBAHN', text: 'Wechsel in die Laufbahn Reservist' })
  })

  it('hängt die Maßnahme an den Kommentar, Freitext von „Sonst.“ wird zum Text', () => {
    expect(mapRecord(rec({ action: 'Sanktion', text: 'Verwarnung', comment: 'Erfunden', penalty: 'Strafe X' }), careers)).toMatchObject({ kind: 'SANKTION', text: 'Sanktion (Verwarnung)', comment: 'Erfunden – Maßnahme: Strafe X' })
    expect(mapRecord(rec({ action: 'Entlassung', comment: 'Erfunden', penalty: 'Sperre' }), careers)).toMatchObject({ kind: 'ENTLASSUNG', text: 'Entlassung', comment: 'Erfunden – Maßnahme: Sperre' })
    expect(mapRecord(rec({ action: 'Sonst.', comment: 'Erfundene Auszeichnung' }), careers)).toMatchObject({ kind: 'SONSTIGES', text: 'Erfundene Auszeichnung', comment: null })
    expect(mapRecord(rec({ action: 'Sonst.', text: 'Verlässt', comment: 'Erfunden' }), careers)).toMatchObject({ kind: 'ENTLASSUNG', text: 'Austritt', comment: 'Erfunden' })
    expect(mapRecord(rec({ action: 'Sonst.', text: 'Eintritt' }), careers)).toMatchObject({ kind: 'WIEDERAUFNAHME', text: 'Wiedereintritt' })
    expect(mapRecord(rec({ action: 'Sonst.', text: 'Vergabe', comment: 'Orden' }), careers).text).toBe('Vergabe: Orden')
  })

  it('übernimmt unbekannte Aktionen als „Sonstiges“ mit Kennzeichen', () => {
    expect(mapRecord(rec({ action: 'Belobigung', target: 'Alpha' }), careers)).toEqual({ kind: 'SONSTIGES', text: 'Belobigung Alpha', comment: null, unknownAction: true })
  })
})

describe('Hilfen der Wochenblätter', () => {
  it('liest Uhrzeiten aus Zeitzellen und Text', () => {
    expect(timeOf(new Date(Date.UTC(1899, 11, 30, 19, 5)))).toBe('19:05')
    expect(timeOf('9:30 Uhr')).toBe('09:30')
    expect(timeOf('abends')).toBeNull()
  })

  it('vergleicht Titel tolerant', () => {
    expect(titleScore('OPERATION Neu', 'Operation Neu')).toBe(3)
    expect(titleScore('Operation Neu (Teil 2)', 'Operation Neu')).toBe(2)
    expect(titleScore('Operation Frostbiss II', 'Frostbiss Rückkehr')).toBe(1)
    expect(titleScore('Operation Hades', 'Operation Zeus')).toBe(0)
  })
})

describe('Personalakten, Wochenblätter und Missionsanmeldung im Importplan', async () => {
  const list = readMemberList(await roundTrip(buildMemberList()))
  const files = readPersonnelFiles(await roundTrip(buildPersonnelFiles()))
  const weeks = readWeeklySheets(await roundTrip(buildWeeklySheets()))
  const signup = readSignupWorkbook(await roundTrip(buildSignupWorkbook()))
  const plan = buildPlan(readDemo(DEMO_HTML), list, ALIASES, { personnelFiles: files, weeklySheets: weeks, signupWorkbook: signup })

  it('liest die Übersicht und alle Akten, ohne Vorlagenzeilen', () => {
    expect(files.files.map(f => [f.sheet, f.name, f.closedOn])).toEqual([['01', 'Alpha', null], ['02', 'Delta', '2024-12-31'], ['03', 'Bravo', null], ['04', 'Echo', '2024-11-01']])
    expect(files.files[0]!.entries).toHaveLength(10)
    expect(files.files[0]!.entries[1]).toMatchObject({ date: '2020-02-01', action: 'Beförderung', text: 'zum', target: 'Jäger', by: 'Bravo', comment: 'Erfundener Kommentar', origin: '01!A3' })
    expect(files.files[0]!.entries[0]!.penalty).toBe('')
  })

  it('übernimmt nur offene Akten aktiver Mitglieder; geschlossene Akten zählen als ausgeschieden', () => {
    expect(new Set(plan.records.map(r => r.callsign))).toEqual(new Set(['Alpha']))
    expect(plan.issues.unknownNames.size).toBe(0)
    expect(isBlocking(plan)).toBe(false)
    expect(plan.counts['Personalakten geschlossen (nicht importiert)']).toBe(2)
    expect(plan.issues.warnings).toContain('Personalakte 03 (Bravo) enthält nur die Vorlage, keine Einträge')
    expect(plan.issues.warnings.some(w => w.startsWith('Ohne offene Personalakte') && w.includes('Charlie'))).toBe(true)
    expect(plan.issues.warnings.some(w => w.includes('ohne Datum verworfen') && w.includes('Feldwebel'))).toBe(true)
  })

  it('schreibt Akteneinträge mit Herkunft und Eintragendem', () => {
    expect(plan.records.map(r => [r.date, r.kind, r.text, r.comment])).toEqual([
      ['2020-01-01', 'EINTRITT', 'Eintritt', null],
      ['2020-02-01', 'BEFÖRDERUNG', 'Beförderung zum Jäger', 'Erfundener Kommentar'],
      ['2021-01-01', 'LAUFBAHN', 'Wechsel in die Laufbahn Truppführung', null],
      ['2022-03-01', 'SANKTION', 'Sanktion', 'Erfundener Verstoß – Maßnahme: Verwarnung'],
      ['2022-05-01', 'SONSTIGES', 'Erfundene Auszeichnung', null],
      ['2022-06-01', 'LAUFBAHN', 'Wechsel in die Laufbahn Reservist', null],
      ['2022-07-01', 'ENTLASSUNG', 'Austritt', 'Erfundener Austritt'],
      ['2023-01-01', 'WIEDERAUFNAHME', 'Wiedereintritt', null],
      ['2024-06-15', 'BEFÖRDERUNG', 'Beförderung zum Unteroffizier', null],
    ])
    expect(plan.records[0]).toMatchObject({ byCallsign: 'Bravo', byName: 'Bravo', importRef: 'Personalakten 2.0!01!A2' })
    expect(plan.records[4]).toMatchObject({ byCallsign: null, byName: 'Unbekannt9' })
  })

  it('nimmt Eintritt und letzte Beförderung aus der Akte, den Rang aus der Mitgliederliste', () => {
    const alpha = plan.members.find(m => m.callsign === 'Alpha')!
    expect(alpha).toMatchObject({ joinedOn: '2023-01-01', lastPromotionOn: '2024-06-15', rank: { name: 'Unteroffizier' } })
    expect(plan.members.find(m => m.callsign === 'Bravo')).toMatchObject({ joinedOn: null, lastPromotionOn: '2024-06-01' })
  })

  it('liest Wochenblätter beider Layouts, verbundene Zellen nur einmal', () => {
    expect(weeks.weeks.map(w => [w.sheet, w.date, w.title, w.mapName, w.start, w.end, w.contact, w.builder, w.state])).toEqual([
      ['24KW52', '2024-12-28', 'Operation „Alt“', 'Stratis', '19:00', '00:15', 'Ali', 'Standardmission', ''],
      ['25KW02', '2025-01-10', 'Operation Neu', 'Altis', '19:00', '23:30', 'Alpha', 'Bravo', 'Event Abgeschlossen'],
      ['25KW01', '2025-01-03', 'Operation Weg', 'Malden', null, null, 'Alpha', 'Alpha', 'Event Ausgefallen - XB'],
    ])
    expect(weeks.notes).toEqual(['Operationen: Blatt „Vorlage“ ist kein Wochenblatt und wird nicht gelesen'])
    const neu = weeks.weeks[1]!
    expect(neu.remarks).toEqual(['Erfundene Beförderung: Bravo -> Uffz.'])
    expect(neu.slots.map(s => [s.group, s.role, s.buddyTeam, s.player, s.mark])).toEqual([
      ['Zeus und Zivis', 'Hauptzeus', null, 'Alpha', 'A'],
      ['Zeus und Zivis', 'Reporter', null, '>20 Spieler', 'V'],
      ['Alpha', 'Sanitäter', 1, 'Bravo', 'A'],
      ['Alpha', 'Schütze', 1, 'Charlie', 'U'],
      ['Alpha', 'Schütze', 2, 'Unbekannt7', 'E'],
      ['Alpha', 'Schütze', 2, '', ''],
      ['Alpha', 'Fallschirmjäger', null, 'BRAVO', 'N'],
    ])
    expect(neu.responses.map(r => [r.name, r.status, r.comment])).toEqual([
      ['Alpha', 'Ja', ''], ['Bravo', 'Abgemeldet', 'Erfundener Grund'], ['Charlie', 'Urlaub', ''], ['Testkonto', 'Nein', ''], ['Delta', 'Ja', ''], ['Alpha', 'Nein', ''], ['Unbekannt8', 'NE', ''],
    ])
    // Leere Vorlagengruppe „XXXX“ wird übersprungen
    expect(weeks.weeks[0]!.slots.map(s => s.group)).toEqual(['Zeus und Zivis', 'Zeus und Zivis'])
  })

  it('ordnet Wochenblätter den Einsätzen zu: Uhrzeit in UTC, Besetzung, Rückmeldungen', () => {
    expect(plan.weeks.map(w => [w.eventNo, w.sheet])).toEqual([[1, '24KW52'], [2, '25KW02']])
    const [alt, neu] = plan.weeks
    // Ende nach Mitternacht = Folgetag; Winterzeit: 19:00 Berlin = 18:00 UTC
    expect(alt!.startsAt?.toISOString()).toBe('2024-12-28T18:00:00.000Z')
    expect(alt!.endsAt?.toISOString()).toBe('2024-12-28T23:15:00.000Z')
    expect(alt!.builderName).toBe('Standardmission')
    expect(neu!).toMatchObject({ builderCallsign: 'Bravo', builderName: '', notes: ['Erfundene Beförderung: Bravo -> Uffz.'] })
    expect(neu!.slots.map(s => [s.roleSlug, s.callsign, s.displayName, s.noShow])).toEqual([
      [null, 'Alpha', '', false],
      [null, null, '>20 Spieler', false],
      ['sanitater', 'Bravo', '', false],
      ['schutze', 'Charlie', '', true],
      ['schutze', null, FORMER_MEMBER, true],
      ['schutze', null, '', false],
      [null, null, 'Bravo', false],
    ])
    expect(neu!.signups).toEqual([
      { callsign: 'Alpha', status: 'yes', comment: '' },
      { callsign: 'Bravo', status: 'no', comment: 'Abgemeldet: Erfundener Grund' },
      { callsign: 'Charlie', status: 'leave', comment: '' },
    ])
  })

  it('bewertet Kennzeichen laut Legende; unbekannte gelten als besetzt', () => {
    expect(['A', 'E', 'U', 'N', 'X', 'Ü', 'V', 'W', 'F', ''].map(markKind)).toEqual(
      ['filled', 'noShow', 'noShow', 'filled', 'filled', 'filled', 'planning', 'planning', 'filled', 'filled'])
  })

  it('meldet Zuordnungsprobleme, ohne zu blockieren', () => {
    expect([...plan.weekUnknownNames.keys()]).toEqual(['Unbekannt7'])
    expect(plan.issues.warnings.some(w => w.includes('Wochenblatt 24KW52') && w.includes('Operation Alt'))).toBe(false)
    expect(plan.issues.warnings.some(w => w.startsWith('Wochenblätter ohne Einsatz (1)') && w.includes('25KW01'))).toBe(true)
    expect(plan.counts['Wochenblätter: doppelte Slots einer Person (als Name übernommen)']).toBe(1)
    expect(plan.markStats.get('A')).toEqual({ slots: 4, participated: 3 })
  })

  it('gleicht die Missionsanmeldung nur ab', () => {
    expect(signup.units.map(u => [u.name, u.lead, u.members])).toEqual([['1. Organisationseinheit', 'Alpha', ['Bravo', 'Geist']], ['Reserve', 'Alpha', ['Bravo']]])
    expect(plan.signupChecks).toContain('Nur in der Live-Liste (fehlen im Export, neuen Export der Originaldatei ablegen): Foxtrot')
    expect(plan.signupChecks.some(c => c.includes('„Geist“ (1. Organisationseinheit) ist kein aktives Mitglied') && c.includes('Bravo: Missionsanmeldung „Reserve“, Demo „1. OE“'))).toBe(true)
    expect(plan.signupChecks).toContain('Nicht im Rollenkatalog: „Fallschirmjäger“ (Slotbezeichnung!A4)')
    expect(plan.signupChecks.some(c => c.includes('Sanitäter: Sheet „Kern-Infanterie“, Demo „Medizin“'))).toBe(true)
  })

  it('schreibt die neuen Abschnitte in den Bericht', () => {
    const report = renderReport(plan, { memberList: 'm.xlsx', demo: 'd.html', personnelFiles: 'p.xlsx', operations: 'o.xlsx', signup: 's.xlsx' })
    expect(report).toContain('## Personalakten')
    expect(report).toContain('## Wochenblätter')
    expect(report).toContain('„Unbekannt7“ – 25KW02!S21')
    expect(report).toContain('## Abgleich Missionsanmeldung')
  })
})

describe('Abgebrochene Einsätze', () => {
  it('ordnet das ausgefallene Wochenblatt der „Ausgefallen“-Spalte desselben Tages zu und übernimmt dessen Titel', async () => {
    const wb = buildMemberList()
    wb.getWorksheet('OPs 24')!.getCell('Y12').value = 'Schütze'
    const plan = buildPlan(readDemo(DEMO_HTML), readMemberList(await roundTrip(wb)), ALIASES, {
      weeklySheets: readWeeklySheets(await roundTrip(buildWeeklySheets())),
    })
    const op = plan.operations.find(o => o.date === '2025-01-03')!
    expect(op.title).toBe('Operation Weg (abgebrochen)')
    expect(op.participations.map(p => p.callsign)).toEqual(['Bravo'])
    expect(plan.weeks.some(w => w.sheet === '25KW01' && w.eventNo === op.eventNo)).toBe(true)
  })
})
