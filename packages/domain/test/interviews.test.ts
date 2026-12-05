import { describe, expect, it } from 'vitest'
import { dossierAccess } from '../src/dossier.ts'
import {
  availabilityIssues,
  type Interviewer,
  interviewerSlots,
  interviewOptionsIssue,
  isAvailable,
  minuteOfDay,
  openInterviewSlots,
} from '../src/interviews.ts'
import { berlinDateTimeToUtc } from '../src/time.ts'

const at = (d: string, t: string) => berlinDateTimeToUtc(d, t)
// Mittwoch, 02.12.2026, 10:00 Berlin
const now = at('2026-12-02', '10:00')
const friday = { weekday: 5, startMinute: 990, endMinute: 1080 } // Fr 16:30–18:00

describe('Gesprächstermine: Anwesenheit', () => {
  it('liest Uhrzeiten und 24:00 als Tagesende', () => {
    expect(minuteOfDay('16:30')).toBe(990)
    expect(minuteOfDay('24:00')).toBe(1440)
    expect(minuteOfDay('25:00')).toBeNull()
  })

  it('meldet zu kurze, schiefe und überlappende Fenster', () => {
    expect(availabilityIssues([friday])).toEqual([])
    expect(availabilityIssues([{ weekday: 5, startMinute: 990, endMinute: 1005 }])[0]).toMatch(/mindestens 30 Minuten/)
    expect(availabilityIssues([{ weekday: 5, startMinute: 991, endMinute: 1080 }])[0]).toMatch(/Viertelstunde/)
    expect(availabilityIssues([friday, { weekday: 5, startMinute: 1050, endMinute: 1140 }])[0]).toMatch(/überschneiden/)
    expect(availabilityIssues([{ weekday: 8, startMinute: 990, endMinute: 1080 }])[0]).toMatch(/Wochentag/)
  })

  it('teilt ein Fenster in 30-Minuten-Termine für zwei Wochen', () => {
    const slots = interviewerSlots({ windows: [friday], blockedDays: [] }, now)
    // Fr 04.12., 11.12. (16.12. liegt hinter dem Horizont von 14 Tagen)
    expect(slots.map(s => s.toISOString())).toEqual([
      at('2026-12-04', '16:30'), at('2026-12-04', '17:00'), at('2026-12-04', '17:30'),
      at('2026-12-11', '16:30'), at('2026-12-11', '17:00'), at('2026-12-11', '17:30'),
    ].map(d => d.toISOString()))
  })

  it('lässt gesperrte Tage und Termine innerhalb des Vorlaufs weg', () => {
    const slots = interviewerSlots({ windows: [friday], blockedDays: ['2026-12-11'] }, at('2026-12-04', '05:00'))
    // 16:30 liegt weniger als 12 Stunden nach 05:00, der 11.12. ist gesperrt, der 18.12. liegt hinter dem Horizont
    expect(slots.map(s => s.toISOString())).toEqual([at('2026-12-04', '17:00'), at('2026-12-04', '17:30')].map(d => d.toISOString()))
  })

  it('rechnet über die Zeitumstellung in Berliner Ortszeit', () => {
    const slots = interviewerSlots({ windows: [{ weekday: 7, startMinute: 600, endMinute: 630 }], blockedDays: [] }, at('2027-03-24', '10:00'))
    expect(slots[0]!.toISOString()).toBe('2027-03-28T08:00:00.000Z') // 10:00 Sommerzeit
  })
})

describe('Gesprächstermine: freie Termine und Wünsche', () => {
  const a: Interviewer = { id: 1, windows: [friday], blockedDays: [], busy: [at('2026-12-04', '17:00')] }
  const b: Interviewer = { id: 2, windows: [{ weekday: 5, startMinute: 1020, endMinute: 1080 }], blockedDays: [], busy: [] }

  it('fasst die Prüfer zusammen und zählt, wie viele frei sind', () => {
    const open = openInterviewSlots([a, b], now).filter(s => s.at < at('2026-12-05', '00:00'))
    expect(open.map(s => [s.at.toISOString(), s.free])).toEqual([
      [at('2026-12-04', '16:30').toISOString(), 1],
      [at('2026-12-04', '17:00').toISOString(), 1],
      [at('2026-12-04', '17:30').toISOString(), 2],
    ])
  })

  it('prüft, ob ein Prüfer zu einem Termin da und frei ist', () => {
    expect(isAvailable(a, at('2026-12-04', '16:30'), now)).toBe(true)
    expect(isAvailable(a, at('2026-12-04', '17:00'), now)).toBe(false)
    expect(isAvailable(b, at('2026-12-04', '16:30'), now)).toBe(false)
  })

  it('nimmt nur freie Termine als Wunsch an', () => {
    const open = openInterviewSlots([a], now)
    expect(interviewOptionsIssue([], open)).toMatch(/mindestens einen/)
    expect(interviewOptionsIssue([at('2026-12-04', '16:30')], open)).toBeNull()
    expect(interviewOptionsIssue([at('2026-12-04', '17:00')], open)).toMatch(/nicht mehr frei/)
    expect(interviewOptionsIssue(Array.from({ length: 9 }, () => at('2026-12-04', '16:30')), open)).toMatch(/höchstens 8/)
  })

  it('zeigt den Reiter Anwesenheit nur im eigenen Profil mit „Anwärter aufnehmen“', () => {
    expect(dossierAccess(['member.onboard'], true).tabs).toContain('anw')
    expect(dossierAccess(['member.onboard'], false).tabs).not.toContain('anw')
    expect(dossierAccess([], true).tabs).not.toContain('anw')
  })
})
