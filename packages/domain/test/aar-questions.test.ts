import { describe, expect, it } from 'vitest'
import {
  aarForm, aarQuestionError, type AarQuestion, type AarQuestionInput, type AarRespondentContext, answerText, checkAnswers, EMPTY_CONDITIONS, summarizeAnswers,
} from '../src/index.ts'

const q = (id: number, over: Partial<AarQuestion> = {}): AarQuestion => ({
  id, key: null, section: 'mission', label: `Frage ${id}`, hint: '', type: 'scale', target: 'none', required: true, inStats: true,
  restricted: false, options: [], conditions: { ...EMPTY_CONDITIONS }, sort: id, active: true, ...over,
})

const ctx = (over: Partial<AarRespondentContext> = {}): AarRespondentContext => ({
  respondentId: 1, eventType: 'main_event', isZeus: false, isParticipant: true, roleId: 10, areaId: 2,
  zeus: [{ id: 5, name: 'Probe' }, { id: 6, name: 'Muster' }], ...over,
})

describe('AAR-Fragenkatalog: Bogen', () => {
  it('Bedingungen: Eventart, Zeus/Teilnehmer, Rolle oder Bereich, inaktiv', () => {
    const qs = [
      q(1),
      q(2, { conditions: { ...EMPTY_CONDITIONS, eventTypes: ['training'] } }),
      q(3, { conditions: { ...EMPTY_CONDITIONS, respondent: 'zeus' } }),
      q(4, { conditions: { ...EMPTY_CONDITIONS, respondent: 'participant' } }),
      q(5, { conditions: { ...EMPTY_CONDITIONS, roleIds: [99], areaIds: [2] } }),
      q(6, { conditions: { ...EMPTY_CONDITIONS, roleIds: [99] } }),
      q(7, { active: false }),
    ]
    expect(aarForm(qs, ctx()).map(i => i.question.id)).toEqual([1, 4, 5])
    expect(aarForm(qs, ctx({ isZeus: true, isParticipant: false, roleId: null, areaId: null, respondentId: 5 })).map(i => i.question.id)).toEqual([1, 3])
  })

  it('Zusatzblock: Fragen nur, wenn der AAR ihn eingeschaltet hat', () => {
    const qs = [q(1), q(2, { section: 'story', conditions: { ...EMPTY_CONDITIONS, extraBlock: true } })]
    expect(aarForm(qs, ctx()).map(i => i.question.id)).toEqual([1])
    expect(aarForm(qs, ctx({ extraBlock: false })).map(i => i.question.id)).toEqual([1])
    expect(aarForm(qs, ctx({ extraBlock: true })).map(i => i.question.id)).toEqual([1, 2])
  })

  it('Fragen je Zeus: ein Ziel je Zeus ohne einen selbst; ohne andere Zeus entfällt die Frage', () => {
    const qs = [q(1, { target: 'each_zeus' })]
    expect(aarForm(qs, ctx())[0]!.targets).toEqual([{ id: 5, name: 'Probe' }, { id: 6, name: 'Muster' }])
    expect(aarForm(qs, ctx({ respondentId: 5, isZeus: true }))[0]!.targets).toEqual([{ id: 6, name: 'Muster' }])
    expect(aarForm(qs, ctx({ respondentId: 5, isZeus: true, zeus: [{ id: 5, name: 'Probe' }] }))).toEqual([])
  })

  it('Reihenfolge: Abschnitt, dann Sortierung', () => {
    const qs = [q(1, { section: 'comments', sort: 0 }), q(2, { section: 'mission', sort: 5 }), q(3, { section: 'mission', sort: 1 })]
    expect(aarForm(qs, ctx()).map(i => i.question.id)).toEqual([3, 2, 1])
  })
})

describe('AAR-Fragenkatalog: Antworten prüfen', () => {
  const people = new Set([5, 6, 7])

  it('Pflichtfragen fehlen, auch je Zeus; optionale nicht', () => {
    const form = aarForm([q(1), q(2, { target: 'each_zeus', label: 'Zeus' }), q(3, { type: 'text', required: false })], ctx())
    const r = checkAnswers(form, [{ questionId: 2, targetId: 5, value: 4, text: '', memberId: null }], people)
    expect(r.missing).toEqual(['Frage 1', 'Zeus · Muster'])
    expect(r.answers).toHaveLength(1)
  })

  it('Werte müssen zum Typ passen; Person muss Teilnehmer sein', () => {
    const form = aarForm([
      q(1),
      q(2, { type: 'percent' }),
      q(3, { type: 'choice', options: ['Hoch', 'Mittel', 'Niedrig'] }),
      q(4, { type: 'person', required: false }),
      q(5, { type: 'yesno' }),
    ], ctx())
    const r = checkAnswers(form, [
      { questionId: 1, targetId: null, value: 7, text: '', memberId: null },
      { questionId: 2, targetId: null, value: 40, text: '', memberId: null },
      { questionId: 3, targetId: null, value: null, text: 'Sehr hoch', memberId: null },
      { questionId: 4, targetId: null, value: null, text: 'Ruhig', memberId: 42 },
      { questionId: 5, targetId: null, value: 0, text: '', memberId: null },
    ], people)
    expect(r.invalid).toEqual(['Frage 1', 'Frage 3', 'Frage 4'])
    expect(r.answers.map(a => a.questionId)).toEqual([2, 5])
  })

  it('Begründung ohne Person zählt als leer, nicht als Fehler', () => {
    const form = aarForm([q(4, { type: 'person', required: false })], ctx())
    expect(checkAnswers(form, [{ questionId: 4, targetId: null, value: null, text: 'Ruhig', memberId: null }], people)).toEqual({ missing: [], invalid: [], answers: [] })
  })

  it('Folgefragen: nur Pflicht und gespeichert, wenn die Bedingung erfüllt ist', () => {
    const qs = [
      q(1, { type: 'yesno', label: 'Standardausrüstung?' }),
      q(2, { type: 'text', label: 'Warum nicht?', conditions: { ...EMPTY_CONDITIONS, ifAnswer: { questionId: 1, values: [0] } } }),
    ]
    const form = aarForm(qs, ctx())
    const yes = checkAnswers(form, [{ questionId: 1, targetId: null, value: 1, text: '', memberId: null }, { questionId: 2, targetId: null, value: null, text: 'alt', memberId: null }], people)
    expect(yes.missing).toEqual([])
    expect(yes.answers.map(a => a.questionId)).toEqual([1])
    const no = checkAnswers(form, [{ questionId: 1, targetId: null, value: 0, text: '', memberId: null }], people)
    expect(no.missing).toEqual(['Warum nicht?'])
  })
})

describe('Person wählen aus der eigenen Gruppe (WUN-73)', () => {
  const lead = { level: null, inGroup: true, up: [], down: [], area: [], group: [{ id: 1, name: 'Ich', sub: 'Schütze' }, { id: 7, name: 'Muster', sub: 'MG' }, { id: 8, name: 'Probe', sub: 'Sani' }] }
  const best = q(1, { section: 'players', type: 'person', target: 'group', required: false })

  it('einmal je Bogen, Auswahl nur aus der Gruppe ohne einen selbst; ohne Gruppe keine Frage', () => {
    const [item] = aarForm([best], ctx({ lead }))
    expect(item!.targets).toEqual([{ id: null, name: '' }])
    expect(item!.choices!.map(c => c.id)).toEqual([7, 8])
    expect(aarForm([best], ctx())).toEqual([])
    expect(aarForm([q(2, { type: 'person' })], ctx())[0]!.choices).toBeUndefined()
  })

  it('Person außerhalb der Gruppe ist ungültig, auch wenn sie Teilnehmer ist', () => {
    const form = aarForm([best], ctx({ lead }))
    const people = new Set([7, 8, 9])
    expect(checkAnswers(form, [{ questionId: 1, targetId: null, value: null, text: '', memberId: 9 }], people).invalid).toEqual(['Frage 1'])
    expect(checkAnswers(form, [{ questionId: 1, targetId: null, value: null, text: 'Ruhig', memberId: 8 }], people).answers).toHaveLength(1)
  })
})

describe('AAR-Fragenkatalog: Auswertung', () => {
  it('Mittelwerte, je Zeus, Stimmen, Texte', () => {
    const qs = [q(1), q(2, { target: 'each_zeus' }), q(3, { type: 'person' }), q(4, { type: 'yesno' }), q(5, { type: 'text' }), q(6)]
    const a = (questionId: number, over: object) => ({ feedbackId: 1, authorId: 1, questionId, targetId: null, value: null, text: '', memberId: null, ...over })
    const res = summarizeAnswers(qs, [
      a(1, { value: 4 }), a(1, { value: 5, authorId: 2 }), a(1, { value: 4, authorId: 3 }),
      a(2, { targetId: 5, value: 5 }), a(2, { targetId: 6, value: 3 }), a(2, { targetId: 5, value: 4 }),
      a(3, { memberId: 7, text: 'Ruhig' }), a(3, { memberId: 7 }), a(3, { memberId: 6 }),
      a(4, { value: 1 }), a(4, { value: 0 }), a(4, { value: 1 }),
      a(5, { text: 'Gutes Briefing' }),
    ])
    expect(res.map(r => r.questionId)).toEqual([1, 2, 3, 4, 5])
    expect(res[0]).toMatchObject({ avg: 4.3, count: 3 })
    expect(res[1]!.byTarget).toEqual([{ targetId: 5, avg: 4.5, count: 2 }, { targetId: 6, avg: 3, count: 1 }])
    expect(res[2]!.votes).toEqual([{ memberId: 7, n: 2 }, { memberId: 6, n: 1 }])
    expect(res[2]!.texts).toEqual([{ authorId: 1, memberId: 7, targetId: null, text: 'Ruhig' }])
    expect(res[3]!.counts).toEqual([{ label: 'Ja', n: 2 }, { label: 'Nein', n: 1 }])
    expect(res[4]!.texts.map(t => t.text)).toEqual(['Gutes Briefing'])
  })

  it('Abstimmungen je Person (z. B. „Formationen verwendet“ je Gruppenführer)', () => {
    const qs = [q(1, { type: 'choice', target: 'lead_up', options: ['Ja', 'Teilweise', 'Nein'] }), q(2, { type: 'yesno', target: 'group' }), q(3, { type: 'yesno' })]
    const a = (questionId: number, over: object) => ({ feedbackId: 1, authorId: 1, questionId, targetId: null, value: null, text: '', memberId: null, ...over })
    const res = summarizeAnswers(qs, [
      a(1, { targetId: 5, text: 'Ja' }), a(1, { targetId: 5, text: 'Nein' }), a(1, { targetId: 6, text: 'Ja' }),
      a(2, { targetId: 7, value: 1 }), a(2, { targetId: 7, value: 0 }),
      a(3, { value: 1 }),
    ])
    expect(res[0]!.target).toBe('lead_up')
    expect(res[0]!.countsByTarget).toEqual([
      { targetId: 5, counts: [{ label: 'Ja', n: 1 }, { label: 'Teilweise', n: 0 }, { label: 'Nein', n: 1 }] },
      { targetId: 6, counts: [{ label: 'Ja', n: 1 }, { label: 'Teilweise', n: 0 }, { label: 'Nein', n: 0 }] },
    ])
    expect(res[1]!.countsByTarget).toEqual([{ targetId: 7, counts: [{ label: 'Ja', n: 1 }, { label: 'Nein', n: 1 }] }])
    expect(res[2]!.countsByTarget).toEqual([])
  })

  it('Antworttext für Export', () => {
    const name = (id: number) => `#${id}`
    expect(answerText({ type: 'scale' }, { value: 4, text: '', memberId: null }, name)).toBe('4/5')
    expect(answerText({ type: 'yesno' }, { value: 0, text: '', memberId: null }, name)).toBe('Nein')
    expect(answerText({ type: 'person' }, { value: null, text: 'Ruhig', memberId: 7 }, name)).toBe('#7 (Ruhig)')
  })
})

describe('AAR-Fragenkatalog: Editor', () => {
  const base: AarQuestionInput = { section: 'mission', label: 'Wie fandest du die Mission?', hint: '', type: 'scale', target: 'none', required: true, inStats: true, restricted: false, options: [], conditions: { ...EMPTY_CONDITIONS }, active: true }
  const others = [q(1, { type: 'yesno' }), q(2, { type: 'text' }), q(3, { type: 'yesno', conditions: { ...EMPTY_CONDITIONS, ifAnswer: { questionId: 9, values: [1] } } })]
  const err = (over: Partial<AarQuestionInput>, c: Partial<Parameters<typeof aarQuestionError>[1]> = {}) =>
    aarQuestionError({ ...base, ...over }, { selfId: 9, questions: others, hasAnswers: false, oldType: null, ...c })

  it('gültige Frage', () => expect(err({})).toBeNull())
  it('Text, Auswahl, Typwechsel mit Antworten', () => {
    expect(err({ label: '  ' })).toMatch('Fragetext')
    expect(err({ type: 'choice', options: ['A'] })).toMatch('zwei Optionen')
    expect(err({ type: 'choice', options: ['A', 'A'] })).toMatch('nur einmal')
    expect(err({ type: 'text' }, { hasAnswers: true, oldType: 'scale' })).toMatch('Typ')
    expect(err({ type: 'person', target: 'each_zeus' })).toMatch('eigenen Gruppe')
    /* WUN-73: Person wählen aus der eigenen Gruppe ist erlaubt, ebenso mehrere Personenfragen */
    expect(err({ type: 'person', target: 'group', section: 'players' })).toBeNull()
    expect(err({ type: 'person', target: 'none', section: 'players' })).toBeNull()
  })
  it('Abhängigkeiten: nur von Ja/Nein oder Auswahl, keine Kreise', () => {
    expect(err({ conditions: { ...EMPTY_CONDITIONS, ifAnswer: { questionId: 2, values: ['x'] } } })).toMatch('Ja/Nein')
    expect(err({ conditions: { ...EMPTY_CONDITIONS, ifAnswer: { questionId: 9, values: [1] } } })).toMatch('sich selbst')
    expect(err({ conditions: { ...EMPTY_CONDITIONS, ifAnswer: { questionId: 3, values: [1] } } })).toMatch('Kreis')
    expect(err({ conditions: { ...EMPTY_CONDITIONS, ifAnswer: { questionId: 1, values: [] } } })).toMatch('mindestens eine')
    expect(err({ conditions: { ...EMPTY_CONDITIONS, ifAnswer: { questionId: 1, values: [0] } } })).toBeNull()
  })
})

describe('Folgefragen unabhängig von der Reihenfolge', () => {
  it('Folgefrage vor ihrer Frage einsortiert: bei passender Antwort Pflicht, sonst nicht', () => {
    const parent = q(1, { type: 'yesno', sort: 20 })
    const child = q(2, { type: 'text', sort: 10, conditions: { ...EMPTY_CONDITIONS, ifAnswer: { questionId: 1, values: [0] } } })
    const form = aarForm([parent, child], ctx())
    expect(form.map(f => f.question.id)).toEqual([2, 1])
    const a = (value: number) => [{ questionId: 1, targetId: null, value, text: '', memberId: null }]
    expect(checkAnswers(form, a(0), new Set()).missing).toEqual(['Frage 2'])
    expect(checkAnswers(form, a(1), new Set()).missing).toEqual([])
  })
})
