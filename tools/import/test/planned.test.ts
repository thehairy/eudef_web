import { describe, expect, it } from 'vitest'
import { renderReport } from '../src/report.ts'
import { buildPlan } from '../src/resolve.ts'
import { weekLabel } from '../src/resolve-planned.ts'
import { readDemo } from '../src/sources/demo.ts'
import { readMemberList } from '../src/sources/member-list.ts'
import { readSignupWorkbook } from '../src/sources/signup-workbook.ts'
import { ALIASES, buildMemberList, buildSignupWorkbook, DEMO_HTML, roundTrip } from './fixture.ts'

describe('Geplante Missionen aus der Missionsanmeldung', async () => {
  const list = readMemberList(await roundTrip(buildMemberList()))
  const signup = readSignupWorkbook(await roundTrip(buildSignupWorkbook()))
  const plan = buildPlan(readDemo(DEMO_HTML), list, ALIASES, { signupWorkbook: signup, today: '2025-01-05' })
  const p = plan.planned

  it('liest nur Slotblätter „KW…“, ohne den Zusatzblock „Geslotted:“, und die Vorplanung', () => {
    expect(signup.weeks.map(w => w.sheet)).toEqual(['KW01 Sa', 'KW02 Fr'])
    expect(signup.weeks[1]!.slots.some(x => x.role.includes(':'))).toBe(false)
    expect(signup.preplan.map(r => [r.week, r.date])).toEqual([['KW 02', null], ['KW 01', '2025-01-04'], ['KW 02 FR', '2025-01-10']])
  })

  it('erkennt KW und Wochentag', () => {
    expect(weekLabel('KW50Fr')).toEqual({ week: 50, weekday: 5 })
    expect(weekLabel('KW 49 SA')).toEqual({ week: 49, weekday: 6 })
    expect(weekLabel('KW 01 2026')).toEqual({ week: 1, weekday: null })
    expect(weekLabel('Vorlage 3.2')).toBeNull()
  })

  it('übernimmt nur Blätter ab heute; das Datum der Vorplanung gilt bei Widerspruch', () => {
    expect(p.missions.map(m => [m.sheet, m.date, m.title, m.start, m.end, m.mapName, m.type])).toEqual([
      ['KW02 Fr', '2025-01-10', 'Operation Bald', '19:00', '23:00', 'Altis', 'main_event'],
    ])
    expect(p.skipped).toEqual(['KW01 Sa 2025-01-04 „Operation Vorbei“: vergangen'])
    expect(plan.issues.warnings.some(w => w.includes('KW02 Fr') && w.includes('laut Blatt 2025-01-03') && w.includes('übernommen 2025-01-10'))).toBe(true)
  })

  it('Zeus aus dem Ansprechpartner, Missionsbauer, Rückmeldungen nur von Mitgliedern', () => {
    const m = p.missions[0]!
    expect(m.zeus).toEqual(['Alpha'])
    expect(m.builderCallsign).toBe('Bravo')
    expect(plan.issues.warnings.some(w => w.includes('„Unbekannt9“ ist kein aktives Mitglied'))).toBe(true)
    expect(m.signups).toEqual([
      { callsign: 'Alpha', status: 'yes', comment: '' },
      { callsign: 'Bravo', status: 'later', comment: 'Erfundener Kommentar' },
      { callsign: 'Charlie', status: 'leave', comment: '' },
    ])
  })

  it('Slots: „V“ = bei Bedarf, Platzhalter als Notiz, Gäste bleiben frei, fehlende Rollen werden angelegt', () => {
    const m = p.missions[0]!
    expect(m.groups.map(g => [g.name, g.slots.map(x => [x.roleSlug, x.roleName, x.buddyTeam, x.closed, x.note, x.callsign])])).toEqual([
      ['Zeus und Zivis', [['zeus', 'Zeus', null, false, '', 'Alpha'], ['schutze', 'Schütze', null, true, 'wenn benötigt', null]]],
      ['Alpha', [['sanitater', 'Sanitäter', 1, false, '', 'Bravo'], [null, 'Fallschirmjäger', 2, false, '', null], ['schutze', 'Schütze', 2, true, 'Bravo voll', null]]],
      ['Charlie', [['schutze', 'Schütze', null, true, 'ignorieren', null], ['schutze', 'Schütze', null, true, '', null]]],
    ])
    expect(p.newRoles).toEqual([{ name: 'Fallschirmjäger', area: 'KI' }])
    expect([...p.guests.keys()]).toEqual(['Besucher7'])
  })

  it('steht im Bericht', () => {
    const report = renderReport(plan, { memberList: 'a.xlsx', demo: 'b.html', demoData: null, personnelFiles: null, operations: null, signup: 'c.xlsx' }, null)
    expect(report).toContain('## Geplante Missionen (1)')
    expect(report).toContain('| KW02 Fr | 2025-01-10 | 19:00–23:00 | Operation Bald | Altis | Alpha | 7 | 2 | 3 |')
    expect(report).toContain('„Fallschirmjäger“ (KI)')
    expect(report).toContain('„Besucher7“')
  })
})
