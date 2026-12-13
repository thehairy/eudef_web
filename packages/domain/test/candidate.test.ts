import { describe, expect, it } from 'vitest'
import {
  type AarQuestion, allowedReviewers, autoReviewers, type CandidateEventCtx, candidateForm, candidateRuleError, candidateRuleOf, countedEvents, EMPTY_CONDITIONS,
  groupSizeOf, type LeadSlot, playedMatches, questionApplies,
} from '../src/index.ts'

const S = (memberId: number, group: string, roleName: string, leadLevel: LeadSlot['leadLevel'] = null): LeadSlot =>
  ({ memberId, name: `P${memberId}`, group, groupName: group, squad: '', roleName, leadLevel })
/* Zugtrupp mit ZgFhr, Gruppe Alpha (GrpFhr, Anwärter 13, Schütze 14), Gruppe Bravo (GrpFhr, Schütze); Zeus 90 und 91 */
const ev: CandidateEventCtx = {
  zeus: [90, 91],
  slots: [S(1, 'Zug', 'ZgFhr.', 'platoon'), S(10, 'Alpha', 'GrpFhr.', 'group'), S(13, 'Alpha', 'Schütze'), S(14, 'Alpha', 'Schütze'), S(20, 'Bravo', 'GrpFhr.', 'group'), S(21, 'Bravo', 'Schütze')],
  present: new Set([1, 10, 13, 14, 20, 21]),
}
const rank = (o: Partial<{ candidateForm: string, candidateOptional: boolean, candidateReviewers: unknown, candidateRequired: unknown, candidateEvents: number | null }> = {}) => ({
  candidateForm: 'full', candidateOptional: false, candidateReviewers: ['mentor', 'platoon_lead', 'main_zeus'], candidateRequired: ['mentor', 'platoon_lead'], candidateEvents: 3, ...o,
})

describe('Anwärter-Bewertung: Regel je Rang (AAR Schritt 7)', () => {
  it('liest die Spalten des Rangs, filtert unbekannte Arten und Pflicht ohne Erlaubnis', () => {
    expect(candidateRuleOf(rank({ candidateReviewers: ['mentor', 'quatsch'], candidateRequired: ['mentor', 'zeus'] })))
      .toEqual({ form: 'full', optional: false, reviewers: ['mentor'], required: ['mentor'], events: 3, roles: [], areas: [] })
  })
  it('kein Bogen ohne Rang oder mit „none“; freiwillig fragt niemand automatisch an', () => {
    expect(candidateRuleOf(null).form).toBe('none')
    expect(candidateRuleOf(rank({ candidateForm: 'none' })).form).toBe('none')
    expect(candidateRuleOf(rank({ candidateOptional: true })).required).toEqual([])
  })
  it('prüft die Einstellung', () => {
    expect(candidateRuleError({ form: 'full', optional: false, reviewers: [], required: [], events: null })).toMatch(/mindestens eine/)
    expect(candidateRuleError({ form: 'full', optional: false, reviewers: ['mentor'], required: ['zeus'], events: null })).toMatch(/nur, wer auch/)
    expect(candidateRuleError({ form: 'simple', optional: false, reviewers: ['mentor'], required: ['mentor'], events: 2 })).toBeNull()
    expect(candidateRuleError({ form: 'none', optional: false, reviewers: [], required: [], events: null })).toBeNull()
  })
})

describe('Anwärter-Bewertung nur nach passender Rolle (WUN-55)', () => {
  const R = (memberId: number, roleId: number | null, areaId: number | null): LeadSlot => ({ ...S(memberId, 'Alpha', 'Rolle'), roleId, areaId })
  const ctx = { slots: [R(13, 7, 3), R(14, 8, 4)] }
  it('liest Rollen und Bereiche des Rangs, unbrauchbare Werte fallen weg', () => {
    const r = candidateRuleOf({ ...rank(), candidateRoles: [7, 7, 'x', -1], candidateAreas: [3, 0] })
    expect(r.roles).toEqual([7])
    expect(r.areas).toEqual([3])
  })
  it('ohne Einschränkung immer bewertbar, auch ohne Slot (z. B. als Zeus)', () => {
    expect(playedMatches({ roles: [], areas: [] }, 99, ctx)).toBe(true)
  })
  it('passende Rolle oder passender Bereich reicht', () => {
    expect(playedMatches({ roles: [7], areas: [] }, 13, ctx)).toBe(true)
    expect(playedMatches({ roles: [], areas: [4] }, 14, ctx)).toBe(true)
    expect(playedMatches({ roles: [99], areas: [3] }, 13, ctx)).toBe(true)
  })
  it('falsche Rolle, falscher Bereich oder kein Slot (Zeus) wird nicht bewertet', () => {
    expect(playedMatches({ roles: [8], areas: [4] }, 13, ctx)).toBe(false)
    expect(playedMatches({ roles: [7], areas: [] }, 90, ctx)).toBe(false)
  })
})

describe('Anwärter-Bewertung: Bewerter im Event', () => {
  const rule = candidateRuleOf(rank())
  it('fragt Mentor und Zugführung automatisch an, ohne den Anwärter selbst', () => {
    expect(autoReviewers(rule, 13, 50, ev)).toEqual([{ reviewerId: 50, kind: 'mentor' }, { reviewerId: 1, kind: 'platoon_lead' }])
    expect(autoReviewers(rule, 1, null, ev)).toEqual([])
  })
  it('erlaubte Bewerter je erster passender Art; Gruppenführer nur der eigenen Gruppe', () => {
    const r = candidateRuleOf(rank({ candidateReviewers: ['main_zeus', 'group_lead', 'zeus'] }))
    expect([...allowedReviewers(r, 13, null, ev)]).toEqual([[90, 'main_zeus'], [10, 'group_lead'], [91, 'zeus']])
  })
  it('„jeder Teilnehmer“ umfasst Anwesende und Zeus', () => {
    const r = candidateRuleOf(rank({ candidateReviewers: ['participant'] }))
    expect([...allowedReviewers(r, 13, null, ev).keys()].sort((a, b) => a - b)).toEqual([1, 10, 14, 20, 21, 90, 91])
  })
  it('Gruppengröße zählt die Anwesenden der eigenen Gruppe', () => {
    expect(groupSizeOf(13, ev)).toBe(3)
    expect(groupSizeOf(99, ev)).toBeNull()
  })
})

describe('Anwärter-Bewertung: Bogen und Zählung', () => {
  const Q = (id: number, section: AarQuestion['section'], forms: ('full' | 'simple')[] = [], sort = id): AarQuestion => ({
    id, key: `q${id}`, section, label: `Frage ${id}`, hint: '', type: 'scale', target: 'none', required: true, inStats: false, restricted: false,
    options: [], conditions: { ...EMPTY_CONDITIONS, candidateForms: forms }, sort, active: true,
  })
  const qs = [Q(1, 'candidate'), Q(2, 'candidate', ['full']), Q(3, 'candidate', ['simple']), Q(4, 'mission')]
  it('voller und vereinfachter Bogen nehmen nur ihre Fragen aus dem Abschnitt', () => {
    expect(candidateForm(qs, 'full').map(i => i.question.id)).toEqual([1, 2])
    expect(candidateForm(qs, 'simple').map(i => i.question.id)).toEqual([1, 3])
  })
  it('Anwärter-Fragen erscheinen nie im normalen Feedbackbogen', () => {
    expect(questionApplies(qs[0]!, { type: 'main_event', isZeus: false, roleId: null, areaId: null, extraBlock: false, hasLead: false, leadLevel: null } as never)).toBe(false)
  })
  it('zählt nur „zählt“ nach der letzten Beförderung', () => {
    const v = [{ date: '2026-10-01', counts: true }, { date: '2026-11-01', counts: true }, { date: '2026-11-08', counts: false }, { date: '2026-12-01', counts: true }]
    expect(countedEvents(v, null)).toBe(3)
    expect(countedEvents(v, '2026-11-01')).toBe(1)
  })
})
