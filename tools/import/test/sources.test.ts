import { describe, expect, it } from 'vitest'
import { literalAfter, parseJsLiteral } from '../src/js-literal.ts'
import { checkHours, renderHoursCheck } from '../src/hours-check.ts'
import { renderReport, isBlocking } from '../src/report.ts'
import { buildPlan, FORMER_MEMBER } from '../src/resolve.ts'
import { readDemo } from '../src/sources/demo.ts'
import { readMemberList } from '../src/sources/member-list.ts'
import { ALIASES, buildMemberList, DEMO_HTML, roundTrip } from './fixture.ts'

describe('JS-Literale der Demo', () => {
  it('liest Objekte, Arrays, Strings mit beiden Anführungszeichen, Kommentare und Verkettung', () => {
    const src = `{ a: 'x', "b": [1, -2.5, true, null,], c: { 'd e': "f\\"g" }, // Kommentar
      h: ('j' + 'k' /* Block */ + 'l') }`
    expect(parseJsLiteral(src).value).toEqual({ a: 'x', b: [1, -2.5, true, null], c: { 'd e': 'f"g' }, h: 'jkl' })
  })

  it('findet Literale hinter einer Fundstelle', () => {
    expect(literalAfter('var X = [1, 2]; var Y = 3;', 'var X = ')).toEqual([1, 2])
    expect(literalAfter('area: {}, area: [\'#1\']', /\barea: (?=\['#)/)).toEqual(['#1'])
    expect(() => literalAfter('nichts', 'var X = ')).toThrow()
  })
})

describe('Stammdaten aus der Demo', () => {
  const master = readDemo(DEMO_HTML)

  it('liest Bereiche mit Farben und Weitergabe', () => {
    expect(master.areas.map(a => a.code)).toEqual(['KI', 'San', 'MSupp'])
    expect(master.areas[1]).toEqual({ code: 'San', name: 'Medizin', color: '#222222', sort: 1 })
    expect(master.areaTransfers).toEqual([{ from: 'San', to: 'KI', factor: 1 }])
  })

  it('liest Laufbahnen, Ranggruppen und Rangtabellen', () => {
    expect(master.careers.find(c => c.name === 'Anwärter')?.exemptFromDrills).toBe(true)
    expect(master.careers.find(c => c.name === 'Mannschaft')?.exemptFromDrills).toBe(false)
    expect(master.rankTracks).toEqual([
      { code: 'M', name: 'Mannschaften', career: 'Mannschaft', sort: 0 },
      { code: 'T', name: 'Truppführer', career: 'Truppführung', sort: 1 },
    ])
    const uffzT = master.ranks.find(r => r.track === 'T' && r.name === 'Unteroffizier')
    expect(uffzT).toMatchObject({ group: 'trf', kiHours: 52, appointment: true, fixedMinDays: 30, fixedRegularDays: 60, func: 'Truppführer V' })
    expect(master.ranks.filter(r => r.name === 'Unteroffizier')).toHaveLength(2)
  })

  it('nimmt den Bereich der Stundengutschrift und ergänzt Rollen aus den Slotbezeichnungen', () => {
    expect(master.roles.map(r => [r.name, r.area])).toEqual([['Zeus', 'MSupp'], ['Sanitäter', 'San'], ['Schütze', 'KI'], ['Kompanieführung', 'KI']])
    expect(master.roles[0]).toMatchObject({ slug: 'zeus', hint: 'Max 1/Mission' })
  })

  it('liest OEs mit Farbe und Mitgliedern', () => {
    expect(master.orgUnits).toEqual([
      { name: '1. OE', kind: 'oe', color: '#444444', sort: 0, members: ['Alpha', 'Bravo'] },
      { name: 'Reserve', kind: 'reserve', color: '#555555', sort: 1, members: ['Charlie'] },
    ])
    expect(master.careerByAffiliation.Soldat).toBe('Mannschaft')
  })
})

describe('Mitgliederliste und Importplan', async () => {
  const wb = await roundTrip(buildMemberList())
  const list = readMemberList(wb)
  const plan = buildPlan(readDemo(DEMO_HTML), list, ALIASES)

  it('importiert aktive Mitglieder, keine Testeinträge', () => {
    expect(plan.members.map(m => m.callsign)).toEqual(['Alpha', 'Bravo', 'Charlie'])
  })

  it('löst Laufbahn, Rang je Rangtabelle und OE auf', () => {
    const [alpha, bravo, charlie] = plan.members
    expect(alpha).toMatchObject({ career: 'Mannschaft', rank: { track: 'M', name: 'Unteroffizier' }, orgUnit: '1. OE', lastActiveOn: '2025-01-10', lastPromotionOn: null })
    expect(bravo).toMatchObject({ career: 'Truppführung', rank: { track: 'T', name: 'Unteroffizier' }, remark: 'Erfundene Bemerkung', lastPromotionOn: '2024-06-01' })
    expect(charlie).toMatchObject({ career: 'Anwärter', rank: { track: 'M', name: 'Schütze' }, orgUnit: 'Reserve' })
    expect(plan.issues.warnings.some(w => w.includes('Alpha') && w.includes('„2022“'))).toBe(true)
  })

  it('liest Prüfwerte der Zeiten, ohne sie zu importieren', () => {
    expect(list.members[0]!.checkHours['Kern-Infanterie']).toEqual({ total: 12.5, training: null })
  })

  it('übernimmt nur eingegebene Altstunden, konstante Formeln zählen als Eingabe', () => {
    expect(plan.legacyHours).toEqual([
      { callsign: 'Alpha', area: 'KI', hours: 100 },
      { callsign: 'Alpha', area: 'San', hours: 2.5 },
      { callsign: 'Bravo', area: 'San', hours: 308.5 },
    ])
    expect(plan.notes.some(n => n.startsWith('STTool: 1 '))).toBe(true)
  })

  it('liest Einsätze alt → neu, ohne Ausfälle, mit abgeleitetem Jahr und zusammengeführten Dubletten', () => {
    expect(plan.operations.map(o => [o.eventNo, o.date, o.title, o.type])).toEqual([
      [1, '2024-12-28', 'Operation Alt', 'main_event'],
      [2, '2025-01-10', 'Operation Neu', 'main_event'],
    ])
    expect(plan.notes.some(n => n.includes('Ausgefallen wegen Server'))).toBe(true)
    expect(plan.notes.some(n => n.includes('1 doppelte Einsatzspalten'))).toBe(true)
  })

  it('zählt abgebrochene Einsätze mit Teilnehmern wie die Sheets', async () => {
    const wb = buildMemberList()
    wb.getWorksheet('OPs 24')!.getCell('Y12').value = 'Schütze'
    const withCancelled = buildPlan(readDemo(DEMO_HTML), readMemberList(await roundTrip(wb)), ALIASES)
    const op = withCancelled.operations.find(o => o.title.startsWith('Ausgefallen'))
    expect(op).toMatchObject({ date: '2025-01-03', creditHours: 4 })
    expect(op!.participations.map(p => [p.callsign, p.area])).toEqual([['Bravo', 'KI']])
    expect(withCancelled.notes.some(n => n.includes('abgebrochene Einsätze werden wie in den Sheets gezählt'))).toBe(true)
  })

  it('übernimmt Teilnahmen mit leerer Bereichszelle (Abzug als Strafe) ohne Stunden', async () => {
    const wb = buildMemberList()
    wb.getWorksheet('OPs 24')!.getCell('Z11').value = null
    const list2 = readMemberList(await roundTrip(wb))
    const p2 = buildPlan(readDemo(DEMO_HTML), list2, ALIASES)
    const alt = p2.operations.find(o => o.title === 'Operation Alt')!
    expect(alt.participations[0]).toMatchObject({ callsign: 'Alpha', roleName: 'Zeus', area: 'MSupp', creditHours: 0 })
    expect(p2.notes.some(n => n.includes('Teilnahmen ohne Bereichszelle') && n.includes('OPs 24!Z11'))).toBe(true)
    // Abgleich rechnet wie das Portal ohne die 3,5 h × 0,1
    const alpha = checkHours(p2, list2).diffs.find(d => d.callsign === 'Alpha' && d.area === 'KI')!
    expect(alpha.portal).toBe(106.5)
  })

  it('führt Ausgeschiedene als „Ehemaliges Mitglied“ und verwirft Testeinträge', () => {
    const alt = plan.operations[0]!
    expect(alt.participations).toEqual([
      { callsign: 'Alpha', displayName: '', roleSlug: 'zeus', roleName: 'Zeus', area: 'MSupp' },
      { callsign: null, displayName: FORMER_MEMBER, roleSlug: 'schutze', roleName: 'Schütze', area: 'KI' },
    ])
    expect(alt.zeus).toEqual([{ callsign: 'Alpha', displayName: '' }]) // „Ali“ per Alias, „Präsentation“ verworfen
    expect(alt.mapName).toBe('Stratis')
    expect(alt.creditHours).toBe(3.5)
    const neu = plan.operations[1]!
    // Bereich laut Sheets (Slotbezeichnung), nicht laut Rollenkatalog – so rechnet die Mitgliederliste die Stunden
    expect(neu.participations.map(p => [p.callsign, p.roleName, p.area])).toEqual([['Alpha', 'Schütze', 'KI'], ['Bravo', 'Sanitäter', 'KI']])
    expect(plan.notes.some(n => n.includes('importiert wird der Bereich laut Sheets'))).toBe(true)
    expect(neu.zeus.map(z => z.callsign)).toEqual(['Alpha', 'Bravo'])
  })

  it('liest die Weitergabe-Faktoren aus „Liste 2.0“ und baut die Weitergaben wie die Mitgliederliste', () => {
    expect(list.transferFactors).toEqual({ zgfToFhr: 0.25, fhrToZgf: 0.2, msuppToKi: 0.1 })
    expect(plan.master.areaTransfers).toEqual([
      { from: 'San', to: 'KI', factor: 1 },
      { from: 'MSupp', to: 'KI', factor: 0.1 },
    ])
    expect(plan.notes.some(n => n.startsWith('Weitergaben laut Mitgliederliste') && n.includes('MSupp→KI × 0.1'))).toBe(true)
  })

  it('gleicht die Stunden mit „Liste 2.0“ ab und erkennt die doppelt gezählten Extras als bekannt', () => {
    const hours = checkHours(plan, list)
    expect(hours.members).toBe(3)
    // Alpha: Extra KI 100 + Extra San 2,5 + Neu 4 h (KI) + Alt 3,5 h Zeus (MSupp × 0,1) = 106,85 h KI; Sheet 12,5
    expect(hours.diffs.find(d => d.callsign === 'Alpha' && d.area === 'KI' && d.kind === 'Gesamtzeit')).toMatchObject({ sheet: 12.5, portal: 106.85, known: false })
    const withKnown = structuredClone(list)
    // Sheet-Formel: KI = eigener Wert + Extra San doppelt
    withKnown.members[0]!.checkHours['Kern-Infanterie'] = { total: 106.85 + 2.5, training: 2 }
    const known = checkHours(plan, withKnown).diffs.find(d => d.callsign === 'Alpha' && d.area === 'KI' && d.kind === 'Gesamtzeit')
    expect(known).toMatchObject({ known: true })
    expect(renderHoursCheck(checkHours(plan, withKnown))).toContain('### Bekannte Abweichungen')
  })

  it('bucht Ausbildungen nur für aktive Mitglieder', () => {
    expect(plan.trainings).toEqual([{
      title: 'Grundausbildung',
      kind: 'training',
      eventNo: null,
      date: null,
      area: 'KI',
      hours: 2,
      trainer: { callsign: 'Alpha', displayName: '' },
      extraTrainers: 1,
      participants: ['Alpha', 'Bravo'],
    }])
  })

  it('bucht Ausbildungszeit aus Manövern nicht als besuchte Ausbildung', () => {
    const l = structuredClone(list)
    const row = (title: string, area: string) => ({ title, area, hours: 4, trainers: [], participants: [{ name: 'Alpha', origin: 'Ausbildungen 24!X11' }], origin: 'Ausbildungen 24!X4' })
    l.trainings.push(row('Operation Neu', 'Kern-Infanterie'), row('Operation Neu', 'Missionsunterstützung'), row('Manöver Q9 2099', 'Kern-Infanterie'))
    const p = buildPlan(readDemo(DEMO_HTML), l, ALIASES)
    const neu = p.operations.find(o => o.title === 'Operation Neu')!
    expect(p.trainings.map(t => [t.title, t.kind, t.eventNo, t.date, t.area])).toEqual([
      ['Grundausbildung', 'training', null, null, 'KI'],
      ['Operation Neu', 'extra', neu.eventNo, '2025-01-10', 'KI'],
      ['Operation Neu', 'extra', neu.eventNo, '2025-01-10', 'MSupp'],
      ['Manöver Q9 2099', 'extra', null, null, 'KI'],
    ])
    expect(p.counts['Manöver-Ausbildungszeit (Buchungen)']).toBe(3)
    expect(p.notes.some(n => n.includes('„Manöver Q9 2099“'))).toBe(true)
  })

  it('importiert Handeinträge als Freigaben, NE als verboten mit Herkunft', () => {
    expect(plan.unlocks).toEqual([
      { callsign: 'Alpha', roleSlug: 'zeus', level: 'X', source: 'X' },
      { callsign: 'Alpha', roleSlug: 'sanitater', level: '1', source: '1-UP' },
      { callsign: 'Alpha', roleSlug: 'schutze', level: 'N', source: 'NE' },
      { callsign: 'Alpha', roleSlug: 'kompaniefuhrung', level: 'N', source: 'V' },
      { callsign: 'Bravo', roleSlug: 'sanitater', level: '2', source: '2-UP' },
      // Formel mit Bezug auf eine andere Zeile passt nicht ins Regelmuster: Ergebnis als feste Freigabe
      { callsign: 'Bravo', roleSlug: 'zeus', level: 'X', source: 'X' },
    ])
    expect(plan.counts['Freigaben aus Formeln als feste Werte (Formel passt nicht ins Regelmuster)']).toBe(1)
  })

  it('macht aus Spaltenformeln bedingte Freigaben und gleicht sie mit dem Sheet ab', () => {
    expect(plan.unlockRules).toEqual([
      { ifRoleSlug: 'sanitater', ifLevels: '2', thenLevel: '1', thenRoleSlugs: ['schutze'] },
      { ifRoleSlug: 'sanitater', ifLevels: 'X', thenLevel: '1', thenRoleSlugs: ['kompaniefuhrung'] },
    ])
    expect(plan.counts['Regel-Abgleich: geprüfte Formelzellen']).toBe(2)
    expect(plan.issues.warnings.filter(w => w.startsWith('Regel-Abgleich'))).toEqual([])
  })

  it('übernimmt das Freigabe-Protokoll', () => {
    expect(plan.unlockLog).toEqual([{ callsign: 'Bravo', at: '2025-01-05', data: { source: 'Rollen CL', how: 'Hinzugefügt', what: '2.UP', area: 'San', role: null, discord: true } }])
  })

  it('speichert Aliase aktiver Mitglieder und verworfene Einträge, keine Ehemaligen', () => {
    expect(plan.aliases).toEqual([
      { alias: 'Ali', callsign: 'Alpha', note: 'aliases.json' },
      { alias: 'Testkonto', callsign: null, note: 'verworfen (Sperrliste)' },
      { alias: 'Präsentation', callsign: null, note: 'verworfen (Sperrliste)' },
    ])
    expect(JSON.stringify(plan.aliases)).not.toContain('Delta')
  })

  it('ist sauber; ohne Alias meldet der Bericht den unbekannten Namen und blockiert', () => {
    expect(isBlocking(plan)).toBe(false)
    const without = buildPlan(readDemo(DEMO_HTML), list, { ...ALIASES, aliases: {} })
    expect(isBlocking(without)).toBe(true)
    expect([...without.issues.unknownNames.keys()]).toEqual(['Ali'])
    const report = renderReport(without, { memberList: 'a.xlsx', demo: 'b.html' })
    expect(report).toContain('Nicht sauber')
    expect(report).toContain('„Ali“ – OPs 24!Z2')
  })
})
