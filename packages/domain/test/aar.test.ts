import { describe, expect, it } from 'vitest'
import {
  aarAbsentees, aarCredit, aarDeadline, aarDefaultEnd, abortHoursFor, abortHoursLabel, canEndEarly, endInstant, aarDueState, aarWindow, areaIssues, attendanceInstant, distributeHours, type DrillCandidate,
  factorOf, factorValid, feedbackEditable, feedbackEditUntil, feedbackSummary, hoursAccount, hoursHeld, missingRatings, partCredit,
  trainerFactorOf,
} from '../src/index.ts'

/* Erfundene Bereiche wie in der Mitgliederliste: 1 KI, 2 San, 3 Fhr, 4 ZgF, 9 MSupp */
const AREAS = [
  { id: 1, code: 'KI', transfers: [] },
  { id: 2, code: 'San', transfers: [{ toAreaId: 1, factor: 1 }] },
  { id: 3, code: 'Fhr', transfers: [{ toAreaId: 1, factor: 1 }, { toAreaId: 4, factor: 0.25 }] },
  { id: 4, code: 'ZgF', transfers: [{ toAreaId: 1, factor: 1 }, { toAreaId: 3, factor: 0.25 }] },
  { id: 9, code: 'MSupp', transfers: [{ toAreaId: 1, factor: 0.1 }] },
]

describe('Einsatzzeit-Gutschrift (AA-08 bis AA-11, AA-14)', () => {
  it('AA-08: Faktor über 0 bis 5, ungültig oder leer = 1', () => {
    expect(factorOf('2')).toBe(2)
    expect(factorOf('1,5')).toBe(1.5)
    expect(factorOf('0')).toBe(1)
    expect(factorOf('5,1')).toBe(1)
    expect(factorOf('abc')).toBe(1)
    expect(factorOf('')).toBe(1)
    expect(factorValid('5')).toBe(true)
    expect(factorValid('-1')).toBe(false)
  })

  it('AA-08: Gutschrift = Dauer × Faktor', () => {
    expect(aarCredit('main_event', '19:00', '23:30', '1').credit).toBe(4.5)
    expect(aarCredit('main_event', '19:00', '23:30', '2').credit).toBe(9)
    expect(aarCredit('main_event', '19:00', '23:30', 'x').credit).toBe(4.5)
  })

  it('AA-10: Ende nach Mitternacht zählt zum nächsten Tag', () => {
    expect(partCredit('21:00', '00:30', null, null)).toBe(3.5)
    expect(partCredit('21:00', '00:30', null, '00:00')).toBe(3)
    const w = aarWindow('2026-11-21', '21:00', '00:30')
    expect(w.endsAt.getTime() - w.startsAt.getTime()).toBe(3.5 * 3_600_000)
    expect(w.endsAt.toISOString()).toBe('2026-11-21T23:30:00.000Z')
    expect(attendanceInstant('2026-11-21', '21:00', '00:15')!.toISOString()).toBe('2026-11-21T23:15:00.000Z')
    expect(attendanceInstant('2026-11-21', '21:00', '22:00')!.toISOString()).toBe('2026-11-21T21:00:00.000Z')
  })

  it('AA-05: anteilige Zeit aus Kommen und Gehen, begrenzt auf die Missionszeit', () => {
    expect(partCredit('19:00', '23:00', '20:00', null)).toBe(3)
    expect(partCredit('19:00', '23:00', null, '21:30')).toBe(2.5)
    expect(partCredit('19:00', '23:00', '18:00', '23:59')).toBe(4)
    expect(partCredit('19:00', '23:00', '20:00', '22:00', 2)).toBe(4)
    expect(partCredit('19:00', '23:00', '23:30', null)).toBe(0)
  })

  it('AA-14: Gutschrift nach Art – Ausbildung gibt Ausbildungszeit, Offduty nichts', () => {
    expect(aarCredit('drill', '19:00', '22:00', '1')).toMatchObject({ credit: 3, operationCredit: 3, trainingCredit: 0 })
    expect(aarCredit('training', '19:00', '21:00', '1')).toMatchObject({ credit: 2, operationCredit: 0, trainingCredit: 2 })
    expect(aarCredit('off_duty', '19:00', '22:00', '2')).toMatchObject({ credit: 0, factor: 0, duration: 3 })
  })

  it('AA-15: gewertetes Offduty gibt Einsatzzeit', () => {
    expect(aarCredit('off_duty', '19:00', '22:00', '1', true).credit).toBe(3)
  })

  it('AA-09: volle Zeit im Bereich der Rolle, weitergegeben per Faktor', () => {
    const d = distributeHours(AREAS, 2, 4)
    expect(d.get(2)).toBe(4)
    expect(d.get(1)).toBe(4)
  })
})

describe('AAR-Frist (AA-02, AA-03)', () => {
  const end = new Date('2026-11-21T22:00:00Z')
  it('24 h nach Missionsende bei Hauptevents und Manövern, sonst keine Frist', () => {
    expect(aarDeadline('main_event', end)!.toISOString()).toBe('2026-11-22T22:00:00.000Z')
    expect(aarDeadline('drill', end)).not.toBeNull()
    expect(aarDeadline('training', end)).toBeNull()
    expect(aarDeadline('off_duty', end)).toBeNull()
  })
  it('Restzeit und überfällig', () => {
    expect(aarDueState('main_event', end, new Date('2026-11-21T21:00:00Z'))).toMatchObject({ due: false, overdue: false })
    expect(aarDueState('main_event', end, new Date('2026-11-22T10:00:00Z'))).toMatchObject({ due: true, overdue: false, msLeft: 12 * 3_600_000 })
    expect(aarDueState('main_event', end, new Date('2026-11-23T10:00:00Z')).overdue).toBe(true)
    expect(aarDueState('training', end, new Date('2026-12-23T10:00:00Z')).overdue).toBe(false)
  })
})

describe('Fehlen beim AAR (AA-17, AA-18)', () => {
  const base: DrillCandidate = { memberId: 0, exempt: false, signup: null, comment: '', onLeave: false, request: null }
  it('AA-17: geslottet und nicht erschienen = unentschuldigt', () => {
    const r = aarAbsentees({ type: 'main_event', present: new Set([1]), planned: [{ memberId: 1, roleId: 5, roleLabel: 'Alpha – Schütze' }, { memberId: 2, roleId: 6, roleLabel: 'Alpha – Sanitäter' }], members: [{ ...base, memberId: 3 }] })
    expect(r).toEqual([expect.objectContaining({ memberId: 2, kind: 'slot', status: 'unexcused', roleLabel: 'Alpha – Sanitäter' })])
  })
  it('AA-17: beim Manöver jedes Mitglied außer Anwärtern und Reservisten', () => {
    const r = aarAbsentees({ type: 'drill', present: new Set([1]), planned: [], members: [{ ...base, memberId: 1 }, { ...base, memberId: 2 }, { ...base, memberId: 3, exempt: true }] })
    expect(r.map(x => [x.memberId, x.status])).toEqual([[2, 'unexcused']])
    expect(r[0]!.info).toBe('Manöver-Pflicht · keine Rückmeldung')
  })
  it('AA-18: Urlaub oder bestätigte Abmeldung mit Grund = entschuldigt, unbestätigt = Abmeldung offen', () => {
    const r = aarAbsentees({
      type: 'drill',
      present: new Set(),
      planned: [],
      members: [
        { ...base, memberId: 1, onLeave: true },
        { ...base, memberId: 2, signup: 'no', comment: 'Arbeit', request: { status: 'approved', decisionReason: '' } },
        { ...base, memberId: 3, signup: 'no', comment: 'Arbeit', request: { status: 'pending', decisionReason: '' } },
        { ...base, memberId: 4, signup: 'no', comment: 'Arbeit', request: { status: 'rejected', decisionReason: 'zu spät' } },
        { ...base, memberId: 5, signup: 'no', comment: '' },
      ],
    })
    expect(r.map(x => [x.memberId, x.status, x.reason])).toEqual([
      [1, 'excused', 'Urlaub'],
      [2, 'excused', 'Arbeit'],
      [3, 'open', 'Arbeit'],
      [4, 'unexcused', 'Abmeldung abgelehnt: zu spät'],
      [5, 'unexcused', ''],
    ])
  })
  it('Wer geslottet war und beim Manöver fehlt, steht nur einmal (als Slot)', () => {
    const r = aarAbsentees({ type: 'drill', present: new Set(), planned: [{ memberId: 2, roleId: 1, roleLabel: 'A' }], members: [{ ...base, memberId: 2, onLeave: true }] })
    expect(r).toHaveLength(1)
    expect(r[0]!.kind).toBe('slot')
  })
})

describe('Pflicht-Feedback (AA-16, FB-02, FB-04 bis FB-06)', () => {
  it('AA-16/FB-04: Stunden zurückgehalten, bis das Feedback abgegeben ist', () => {
    expect(hoursHeld({ feedbackRequired: true, submitted: false, credit: 4 })).toBe(true)
    expect(hoursHeld({ feedbackRequired: true, submitted: true, credit: 4 })).toBe(false)
    expect(hoursHeld({ feedbackRequired: false, submitted: false, credit: 4 })).toBe(false)
    expect(hoursHeld({ feedbackRequired: true, submitted: false, credit: 0 })).toBe(false)
  })
  it('FB-02: vier Pflichtbewertungen 1–5, „Zeus“ entfällt für den Zeus', () => {
    expect(missingRatings({ mission: 3, zeus: null, team: 6, lead: 1 }, false)).toEqual(['Zeus', 'Team'])
    expect(missingRatings({ mission: 3, zeus: null, team: 4, lead: 1 }, true)).toEqual([])
  })
  it('FB-05: eigenes Feedback 7 Tage bis 23:59 Uhr bearbeitbar', () => {
    expect(feedbackEditUntil('2026-11-21').toISOString()).toBe('2026-11-28T22:59:59.999Z')
    expect(feedbackEditable('2026-11-21', new Date('2026-11-28T22:59:00Z'))).toBe(true)
    expect(feedbackEditable('2026-11-21', new Date('2026-11-28T23:00:00Z'))).toBe(false)
  })
  it('FB-06: Durchschnitte, Anzahl und Stimmen', () => {
    const s = feedbackSummary([
      { ratingMission: 4, ratingZeus: 5, ratingTeam: 3, ratingLead: 4, bestMemberId: 7, worstMemberId: null },
      { ratingMission: 5, ratingZeus: null, ratingTeam: 4, ratingLead: 4, bestMemberId: 7, worstMemberId: 8 },
      { ratingMission: 3, ratingZeus: 4, ratingTeam: 4, ratingLead: 5, bestMemberId: 9, worstMemberId: null },
    ])
    expect(s.count).toBe(3)
    expect(s.avg).toEqual({ mission: 4, zeus: 4.5, team: 3.7, lead: 4.3 })
    expect(s.best).toEqual([{ memberId: 7, n: 2 }, { memberId: 9, n: 1 }])
    expect(s.worst).toEqual([{ memberId: 8, n: 1 }])
  })
})

describe('Stundenkonten (ZR-01 bis ZR-04)', () => {
  it('ZR-04: Weitergabe per Faktor, nicht verkettet (3 h Fhr → 3 h Fhr, 3 h KI, 0,75 h ZgF)', () => {
    const a = hoursAccount({ areas: AREAS, legacy: [], participations: [{ areaId: 3, credit: 3, held: false }], specials: [], trainings: [] })
    expect(a.get(3)!.operation).toBe(3)
    expect(a.get(1)!.operation).toBe(3)
    expect(a.get(4)!.operation).toBe(0.75)
  })
  it('ZR-01: Einsatzzeit aus Altstunden und Teilnahmen im Bereich des Slots; zurückgehaltene getrennt', () => {
    const a = hoursAccount({
      areas: AREAS,
      legacy: [{ areaId: 1, hours: 100 }, { areaId: 9, hours: 10 }],
      participations: [{ areaId: 2, credit: 4, held: false }, { areaId: 2, credit: 2, held: true }],
      specials: [],
      trainings: [],
    })
    expect(a.get(1)).toEqual({ operation: 105, training: 0, held: 2 })
    expect(a.get(2)).toEqual({ operation: 4, training: 0, held: 2 })
    expect(a.get(9)!.operation).toBe(10)
  })
  it('ZR-02/ZR-03: Ausbildungszeit getrennt; besondere Einsatzzeit wird weitergegeben wie gespielte Zeit, Abzug negativ', () => {
    const a = hoursAccount({
      areas: AREAS,
      legacy: [],
      participations: [],
      specials: [{ kind: 'operation', areaId: 2, hours: -1.5 }, { kind: 'training', areaId: 3, hours: 2 }],
      trainings: [{ areaId: 3, hours: 1.5 }],
    })
    expect(a.get(2)!.operation).toBe(-1.5)
    expect(a.get(1)!.operation).toBe(-1.5)
    expect(a.get(3)!.training).toBe(3.5)
  })
})

describe('06.2 Bereiche (AD-11, AD-25)', () => {
  it('AD-11: Ausbilder-Faktor 0 bis 2, sonst Standard 0,5', () => {
    expect(trainerFactorOf(0)).toBe(0)
    expect(trainerFactorOf('1,5')).toBe(1.5)
    expect(trainerFactorOf(3)).toBe(0.5)
    expect(trainerFactorOf(null)).toBe(0.5)
  })
  it('AD-25: Kürzel und Name Pflicht, Kürzel eindeutig, Faktor über 0 bis 5', () => {
    expect(areaIssues([{ id: 1, code: 'KI', name: 'Kern', color: '#fff', transfers: [] }])).toEqual([])
    expect(areaIssues([
      { id: 1, code: 'KI', name: 'Kern', color: '#fff', transfers: [{ toAreaId: 1, factor: 1 }] },
      { id: 2, code: 'ki', name: 'Doppelt', color: '#fff', transfers: [{ toAreaId: 1, factor: 6 }] },
      { id: null, code: '', name: 'Neu', color: '#fff', transfers: [] },
    ])).toEqual([
      'KI: Ein Bereich gibt keine Zeit an sich selbst weiter.',
      'Kürzel ki gibt es schon.',
      'ki: Faktor über 0 bis 5 angeben.',
      'Kürzel und Name angeben.',
    ])
  })
})

describe('Mission vorzeitig beenden und abbrechen', () => {
  const m = { status: 'published', startsAt: new Date('2026-12-05T19:00:00Z'), endsAt: new Date('2026-12-05T23:00:00Z') }

  it('beenden nur veröffentlicht, nach Beginn und vor dem geplanten Ende', () => {
    expect(canEndEarly(m, new Date('2026-12-05T18:59:00Z'))).toBe(false)
    expect(canEndEarly(m, new Date('2026-12-05T19:00:00Z'))).toBe(true)
    expect(canEndEarly(m, new Date('2026-12-05T22:59:00Z'))).toBe(true)
    expect(canEndEarly(m, new Date('2026-12-05T23:00:00Z'))).toBe(false)
    expect(canEndEarly({ ...m, status: 'ended' }, new Date('2026-12-05T20:00:00Z'))).toBe(false)
  })

  it('Ende auf die volle Minute abgerundet', () => {
    expect(endInstant(new Date('2026-12-05T20:41:59.900Z')).toISOString()).toBe('2026-12-05T20:41:00.000Z')
  })

  it('Stundenregeln je Art: Offduty keine, Ausbildung ohne „Nur Kern-Infanterie“', () => {
    expect(abortHoursFor('main_event').map(x => x.key)).toEqual(['normal', 'none', 'partial', 'core_inf'])
    expect(abortHoursFor('drill').map(x => x.key)).toContain('core_inf')
    expect(abortHoursFor('training').map(x => x.key)).toEqual(['normal', 'none', 'partial'])
    expect(abortHoursFor('off_duty')).toEqual([])
    expect(abortHoursLabel('core_inf')).toBe('Nur Kern-Infanterie')
  })

  it('Vorschlag fürs Ende: „Normale Zeit“ bis zum geplanten Ende, sonst bis zum Abbruch', () => {
    const early = { endsAt: new Date('2026-12-05T20:30:00Z'), plannedEndsAt: new Date('2026-12-05T23:00:00Z') }
    expect(aarDefaultEnd(early, 'normal')).toBe(early.plannedEndsAt)
    expect(aarDefaultEnd(early, 'partial')).toBe(early.endsAt)
    expect(aarDefaultEnd(early, 'core_inf')).toBe(early.endsAt)
    expect(aarDefaultEnd(early, null)).toBe(early.endsAt)
    expect(aarDefaultEnd({ endsAt: early.endsAt, plannedEndsAt: null }, 'normal')).toBe(early.endsAt)
  })

  it('„Keine Zeit“ schreibt nichts gut, auch mit Faktor und bei Ausbildung', () => {
    expect(aarCredit('main_event', '20:00', '22:00', '2', false, 'none')).toMatchObject({ factor: 0, credit: 0, operationCredit: 0, duration: 2 })
    expect(aarCredit('training', '20:00', '22:00', '1', false, 'none')).toMatchObject({ credit: 0, trainingCredit: 0 })
    expect(aarCredit('main_event', '20:00', '21:30', '1', false, 'partial').credit).toBe(1.5)
    expect(partCredit('20:00', '22:00', '21:00', '', aarCredit('main_event', '20:00', '22:00', '1', false, 'none').factor)).toBe(0)
  })
})
