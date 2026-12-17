import type { LeadLevel, LeadRelations } from './aar-lead.ts'
import type { EventType } from './event.ts'

/*
 * AAR-Fragenkatalog (Schritt 1 des neuen AAR, Wunsch 07.12.2026): Statt eines festen Feedbackbogens pflegt die
 * Führung Fragen mit Typ, Ziel und Bedingungen im Adminpanel. Hier liegt die reine Logik: welche Fragen eine Person
 * sieht, Prüfung der Antworten und die anonyme Auswertung.
 */

export const AAR_QUESTION_TYPES = ['scale', 'yesno', 'choice', 'percent', 'text', 'person'] as const
export type AarQuestionType = (typeof AAR_QUESTION_TYPES)[number]

export const AAR_QUESTION_TYPE_LABELS: Record<AarQuestionType, string> = {
  scale: 'Skala 1–5',
  yesno: 'Ja / Nein',
  choice: 'Auswahl',
  percent: 'Prozent (0–100)',
  text: 'Freitext',
  person: 'Person wählen (+ Begründung)',
}

/** Abschnitte des Bogens, in dieser Reihenfolge angezeigt */
export const AAR_SECTIONS = [
  { key: 'mission', label: 'Bewertung der Mission' },
  { key: 'story', label: 'Story & Hintergrund' },
  { key: 'training', label: 'Ausbildung' },
  { key: 'lead', label: 'Führung' },
  { key: 'players', label: 'Spieler' },
  { key: 'role', label: 'Eigene Rolle' },
  { key: 'equipment', label: 'Ausrüstung' },
  { key: 'comments', label: 'Kommentare' },
  /* AAR Schritt 7: Bogen, mit dem Bewerter einen Anwärter bewerten (nicht Teil des Feedbackbogens) */
  { key: 'candidate', label: 'Anwärter-Bewertung' },
] as const
export type AarSection = (typeof AAR_SECTIONS)[number]['key']
export const AAR_SECTION_KEYS = AAR_SECTIONS.map(x => x.key) as unknown as readonly [AarSection, ...AarSection[]]

/**
 * Worauf sich eine Frage bezieht: einmal je Bogen, einmal je Zeus des Events (ohne einen selbst) oder – Schritt 4 –
 * je Führer über einem, je Führer unter einem und je Mitglied der eigenen Gruppe (siehe aar-lead.ts)
 */
export const AAR_TARGETS = ['none', 'each_zeus', 'lead_up', 'lead_down', 'group', 'area_down'] as const
export type AarTarget = (typeof AAR_TARGETS)[number]
export const AAR_TARGET_LABELS: Record<AarTarget, string> = {
  none: 'Einmal je Bogen',
  each_zeus: 'Je Zeus einzeln',
  lead_up: 'Je eigenem Führer (nach oben)',
  lead_down: 'Je geführtem Führer (nach unten)',
  group: 'Je Mitglied der eigenen Gruppe',
  area_down: 'Je Person im eigenen Fachbereich (Fachführung)',
}

/** „Person wählen“ kennt nur zwei Bezüge: wählbar sind alle Teilnehmer oder nur die eigene Gruppe (WUN-73) */
export const AAR_PERSON_TARGETS = ['none', 'group'] as const satisfies readonly AarTarget[]
export const AAR_PERSON_TARGET_LABELS: Record<(typeof AAR_PERSON_TARGETS)[number], string> = {
  none: 'Auswahl aus allen Teilnehmern',
  group: 'Auswahl aus der eigenen Gruppe',
}

/** Bezeichnung des Bezugs einer Frage; bei „Person wählen“ die Auswahl */
export function aarTargetLabel(q: Pick<AarQuestion, 'type' | 'target'>): string {
  return q.type === 'person' && (q.target === 'none' || q.target === 'group') ? AAR_PERSON_TARGET_LABELS[q.target] : AAR_TARGET_LABELS[q.target]
}

/** Wer die Frage beantwortet */
export const AAR_RESPONDENTS = ['all', 'participant', 'zeus'] as const
export type AarRespondent = (typeof AAR_RESPONDENTS)[number]
export const AAR_RESPONDENT_LABELS: Record<AarRespondent, string> = {
  all: 'Alle',
  participant: 'Nur Teilnehmer (nicht Zeus)',
  zeus: 'Nur Zeus',
}

export interface AarConditions {
  /** Eventarten, leer = alle */
  eventTypes: EventType[]
  respondent: AarRespondent
  /** Rolle oder Bereich des eigenen Slots; beide leer = egal, sonst reicht eine Übereinstimmung */
  roleIds: number[]
  areaIds: number[]
  /** Nur zeigen, wenn eine andere Frage so beantwortet wurde (Ja/Nein: 1/0, Auswahl: Text der Option) */
  ifAnswer: { questionId: number, values: (number | string)[] } | null
  /** Nur, wenn wer den AAR schreibt den Zusatzblock (Story, Hintergrund, Ziele) eingeschaltet hat */
  extraBlock: boolean
  /** Nur, wer im Bogen Führer bewertet (nach oben oder unten; ohne Gruppe gibt es keine) */
  hasLead: boolean
  /** Nur Führer dieser Ebenen (Führungsebene der eigenen Rolle); leer = alle */
  leadLevels: LeadLevel[]
  /** Nur Abschnitt „Anwärter-Bewertung“: in diesen Varianten des Bogens; leer = beide */
  candidateForms: ('full' | 'simple')[]
}

export const EMPTY_CONDITIONS: AarConditions = { eventTypes: [], respondent: 'all', roleIds: [], areaIds: [], ifAnswer: null, extraBlock: false, hasLead: false, leadLevels: [], candidateForms: [] }

export interface AarQuestion {
  id: number
  /** Fester Schlüssel der mitgelieferten Fragen (mission, zeus, best, …), sonst null */
  key: string | null
  section: AarSection
  label: string
  /** Erklärung hinter dem „i“ */
  hint: string
  type: AarQuestionType
  target: AarTarget
  required: boolean
  /** Erscheint in der missionsübergreifenden Statistik */
  inStats: boolean
  /** Auswertung nur mit Recht „Schlechtester Spieler einsehen“ (feedback.worst) */
  restricted: boolean
  options: string[]
  conditions: AarConditions
  sort: number
  active: boolean
}

/** Wer den Bogen ausfüllt und in welchem Event */
export interface AarRespondentContext {
  respondentId: number
  eventType: EventType
  isZeus: boolean
  isParticipant: boolean
  roleId: number | null
  areaId: number | null
  zeus: readonly { id: number, name: string }[]
  /** Zusatzblock im AAR eingeschaltet */
  extraBlock?: boolean
  /** Führungsbeziehungen aus der Slotliste (fehlt = keine) */
  lead?: LeadRelations
}

/** Ziel einer Frage; `sub` erklärt die Beziehung („Dein Gruppenführer · GrpFhr.“) */
export interface AarFormTarget { id: number | null, name: string, sub?: string }
/**
 * `choices`: nur bei „Person wählen“ mit Bezug „Eigene Gruppe“ (z. B. „Bester Spieler der Gruppe“, WUN-73) – die
 * Frage kommt einmal je Bogen, gewählt wird nur aus der eigenen Gruppe (ohne einen selbst). Fehlt = alle Teilnehmer.
 */
export interface AarFormItem { question: AarQuestion, targets: AarFormTarget[], choices?: { id: number, name: string, sub?: string }[] }

export function questionApplies(q: AarQuestion, ctx: AarRespondentContext): boolean {
  if (!q.active || q.section === 'candidate') return false
  const c = q.conditions
  if (c.eventTypes.length && !c.eventTypes.includes(ctx.eventType)) return false
  if (c.respondent === 'zeus' && !ctx.isZeus) return false
  if (c.respondent === 'participant' && (ctx.isZeus || !ctx.isParticipant)) return false
  if (c.leadLevels.length && !(ctx.lead?.level && c.leadLevels.includes(ctx.lead.level))) return false
  if (c.extraBlock && !ctx.extraBlock) return false
  if (c.hasLead && !(ctx.lead && (ctx.lead.up.length || ctx.lead.down.length))) return false
  if (c.roleIds.length || c.areaIds.length) {
    const hit = (ctx.roleId != null && c.roleIds.includes(ctx.roleId)) || (ctx.areaId != null && c.areaIds.includes(ctx.areaId))
    if (!hit) return false
  }
  return true
}

function sectionIndex(s: AarSection) {
  return AAR_SECTION_KEYS.indexOf(s)
}

export function sortQuestions<T extends Pick<AarQuestion, 'section' | 'sort' | 'id'>>(qs: readonly T[]): T[] {
  return [...qs].sort((a, b) => sectionIndex(a.section) - sectionIndex(b.section) || a.sort - b.sort || a.id - b.id)
}

/** Fragen, die eine Person sieht, mit ihren Zielen. Fragen je Zeus/Führer/Gruppe ohne Ziel entfallen. */
export function aarForm(questions: readonly AarQuestion[], ctx: AarRespondentContext): AarFormItem[] {
  const out: AarFormItem[] = []
  for (const q of sortQuestions(questions)) {
    if (!questionApplies(q, ctx)) continue
    if (q.type === 'person' && q.target === 'group') {
      /* Person wählen mit Bezug „Eigene Gruppe“: einmal je Bogen, Auswahl nur aus der eigenen Gruppe */
      const choices = (ctx.lead?.group ?? []).filter(p => p.id !== ctx.respondentId).map(p => ({ id: p.id, name: p.name, sub: p.sub }))
      if (choices.length) out.push({ question: q, targets: [{ id: null, name: '' }], choices })
    }
    else if (q.target === 'each_zeus') {
      const targets = ctx.zeus.filter((z, i) => z.id !== ctx.respondentId && ctx.zeus.findIndex(o => o.id === z.id) === i).map(z => ({ id: z.id, name: z.name }))
      if (targets.length) out.push({ question: q, targets })
    }
    else if (q.target === 'lead_up' || q.target === 'lead_down' || q.target === 'group' || q.target === 'area_down') {
      const list = ctx.lead ? { lead_up: ctx.lead.up, lead_down: ctx.lead.down, group: ctx.lead.group, area_down: ctx.lead.area ?? [] }[q.target] : []
      const targets = list.filter(p => p.id !== ctx.respondentId).map(p => ({ id: p.id, name: p.name, sub: p.sub }))
      if (targets.length) out.push({ question: q, targets })
    }
    else {
      out.push({ question: q, targets: [{ id: null, name: '' }] })
    }
  }
  return out
}

/** Eine Antwort: Zahl (Skala, Ja=1/Nein=0, Prozent), Text (Freitext, Auswahl, Begründung) oder gewählte Person */
export interface AarAnswer {
  questionId: number
  targetId: number | null
  value: number | null
  text: string
  memberId: number | null
}

const targetKey = (questionId: number, targetId: number | null) => `${questionId}:${targetId ?? ''}`

/** Ist die Folgefrage sichtbar? (Bedingung „wenn Frage X so beantwortet wurde“) */
export function conditionMet(q: AarQuestion, answers: readonly AarAnswer[], questions: readonly AarQuestion[]): boolean {
  const c = q.conditions.ifAnswer
  if (!c) return true
  const parent = questions.find(x => x.id === c.questionId)
  if (!parent) return true
  const a = answers.find(x => x.questionId === c.questionId && x.targetId == null)
  if (!a) return false
  const v = parent.type === 'choice' ? a.text : a.value
  return v != null && c.values.includes(v)
}

/**
 * Sichtbare Fragen: ohne Bedingung immer, Folgefragen nur, wenn ihre Frage sichtbar ist und `met` zutrifft. Eine
 * Bedingung auf eine Frage außerhalb des Bogens gilt als erfüllt. Unabhängig von der Reihenfolge, Kreise bleiben aus.
 */
export function visibleQuestions<Q extends { id: number, conditions: { ifAnswer: { questionId: number } | null } }>(questions: readonly Q[], met: (q: Q) => boolean): Set<number> {
  const memo = new Map<number, boolean>()
  const vis = (q: Q, depth: number): boolean => {
    const known = memo.get(q.id)
    if (known !== undefined) return known
    const c = q.conditions.ifAnswer
    const parent = c ? questions.find(x => x.id === c.questionId) : undefined
    const ok = !c || !parent || (depth < 20 && vis(parent, depth + 1) && met(q))
    memo.set(q.id, ok)
    return ok
  }
  return new Set(questions.filter(q => vis(q, 0)).map(q => q.id))
}

export function isAnswered(q: AarQuestion, a: AarAnswer | undefined): boolean {
  if (!a) return false
  switch (q.type) {
    case 'scale': return a.value != null && Number.isInteger(a.value) && a.value >= 1 && a.value <= 5
    case 'yesno': return a.value === 0 || a.value === 1
    case 'percent': return a.value != null && Number.isInteger(a.value) && a.value >= 0 && a.value <= 100
    case 'choice': return !!a.text && q.options.includes(a.text)
    case 'text': return !!a.text.trim()
    case 'person': return a.memberId != null
  }
}

/** Anzeigename einer Frage mit Ziel: „Zeus · Muster“ */
export function answerLabel(q: Pick<AarQuestion, 'label'>, target: AarFormTarget): string {
  return target.id != null && target.name ? `${q.label} · ${target.name}` : q.label
}

export interface AarCheck {
  /** Fehlende Pflichtangaben (Anzeigenamen) */
  missing: string[]
  /** Ungültige Werte */
  invalid: string[]
  /** Bereinigte Antworten: nur sichtbare Fragen, nur beantwortete */
  answers: AarAnswer[]
}

/**
 * Prüft einen Bogen: unbekannte oder unsichtbare Fragen fallen weg, Pflichtfragen müssen beantwortet sein,
 * Werte müssen zum Typ passen. Gewählte Personen müssen in `people` stehen (Teilnehmer ohne einen selbst), bei Fragen
 * mit `choices` (eigene Gruppe) in dieser Liste.
 */
export function checkAnswers(form: readonly AarFormItem[], input: readonly AarAnswer[], people: ReadonlySet<number>): AarCheck {
  const byKey = new Map(input.map(a => [targetKey(a.questionId, a.targetId), a]))
  const questions = form.map(f => f.question)
  const out: AarAnswer[] = []
  const missing: string[] = []
  const invalid: string[] = []
  for (const { question: q, targets, choices } of form) {
    const allowed = choices ? new Set(choices.map(c => c.id)) : people
    for (const t of targets) {
      const raw = byKey.get(targetKey(q.id, t.id))
      const a: AarAnswer | undefined = raw && {
        questionId: q.id,
        targetId: t.id,
        value: q.type === 'scale' || q.type === 'yesno' || q.type === 'percent' ? raw.value : null,
        text: q.type === 'text' || q.type === 'choice' || q.type === 'person' ? (raw.text ?? '').trim().slice(0, 2000) : '',
        memberId: q.type === 'person' ? raw.memberId : null,
      }
      if (!a) continue
      const answered = isAnswered(q, a)
      /* Etwas eingegeben, das nicht passt (z. B. 7 auf einer Skala); eine Begründung ohne Person zählt als leer */
      const filled = a.value != null || a.memberId != null || (q.type !== 'person' && !!a.text)
      if (!answered && filled) invalid.push(answerLabel(q, t))
      else if (answered && q.type === 'person' && !allowed.has(a.memberId!)) invalid.push(answerLabel(q, t))
      else if (answered) out.push(a)
    }
  }
  /* Folgefragen erst nach allen Antworten prüfen; Ketten unabhängig von der Reihenfolge im Bogen (eine Folgefrage
     kann im Editor vor ihre Frage sortiert sein) */
  const visible = visibleQuestions(questions, q => conditionMet(q, out, questions))
  const kept = out.filter(a => visible.has(a.questionId))
  for (const { question: q, targets } of form) {
    if (!q.required || !visible.has(q.id)) continue
    for (const t of targets) {
      if (!kept.some(a => a.questionId === q.id && a.targetId === t.id)) missing.push(answerLabel(q, t))
    }
  }
  return { missing, invalid: [...new Set(invalid)], answers: kept }
}

/* ------------------------------------------------------------------ Auswertung */

export interface StoredAnswer extends AarAnswer {
  feedbackId: number
  /** Wer den Bogen abgegeben hat (null = gelöschtes Mitglied) */
  authorId: number | null
}

export interface AarQuestionResult {
  questionId: number
  key: string | null
  section: AarSection
  label: string
  type: AarQuestionType
  /** Worauf sich die Frage bezieht (einmal, je Zeus, je Führer, je Gruppenmitglied) */
  target: AarTarget
  restricted: boolean
  count: number
  /** Skala/Prozent: Mittelwert (eine Nachkommastelle) */
  avg: number | null
  /** Je Ziel (Fragen je Zeus), sonst leer */
  byTarget: { targetId: number | null, avg: number | null, count: number }[]
  /** Ja/Nein und Auswahl: Stimmen je Antwort */
  counts: { label: string, n: number }[]
  /** Ja/Nein und Auswahl je Ziel (z. B. „Formationen verwendet“ je Gruppenführer), sonst leer */
  countsByTarget: { targetId: number | null, counts: { label: string, n: number }[] }[]
  /** Person: Stimmen je gewählter Person */
  votes: { memberId: number, n: number }[]
  /** Freitexte und Begründungen */
  /** `targetId`: worüber (Fragen je Zeus, Führer, Gruppenmitglied) */
  texts: { authorId: number | null, memberId: number | null, targetId: number | null, text: string }[]
}

const avg1 = (xs: readonly number[]) => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length * 10) / 10 : null

/** Anonyme Auswertung je Frage; Fragen ohne Antworten fehlen, außer sie sind aktiv */
export function summarizeAnswers(questions: readonly AarQuestion[], answers: readonly StoredAnswer[]): AarQuestionResult[] {
  const out: AarQuestionResult[] = []
  for (const q of sortQuestions(questions)) {
    const mine = answers.filter(a => a.questionId === q.id)
    if (!mine.length) continue
    const nums = mine.map(a => a.value).filter((v): v is number => v != null)
    const res: AarQuestionResult = {
      questionId: q.id,
      key: q.key,
      section: q.section,
      label: q.label,
      type: q.type,
      target: q.target,
      restricted: q.restricted,
      count: mine.length,
      avg: q.type === 'scale' || q.type === 'percent' ? avg1(nums) : null,
      byTarget: [],
      counts: [],
      countsByTarget: [],
      votes: [],
      texts: [],
    }
    if (q.target !== 'none' && (q.type === 'scale' || q.type === 'percent')) {
      const ids = [...new Set(mine.map(a => a.targetId))]
      res.byTarget = ids.map((id) => {
        const vs = mine.filter(a => a.targetId === id).map(a => a.value).filter((v): v is number => v != null)
        return { targetId: id, avg: avg1(vs), count: vs.length }
      }).sort((a, b) => (a.targetId ?? 0) - (b.targetId ?? 0))
    }
    if (q.type === 'yesno') {
      res.counts = [{ label: 'Ja', n: mine.filter(a => a.value === 1).length }, { label: 'Nein', n: mine.filter(a => a.value === 0).length }]
    }
    if (q.type === 'choice') {
      const labels = [...q.options, ...new Set(mine.map(a => a.text).filter(t => !q.options.includes(t)))]
      res.counts = labels.map(label => ({ label, n: mine.filter(a => a.text === label).length })).filter(c => c.n || q.options.includes(c.label))
    }
    if (q.target !== 'none' && (q.type === 'yesno' || q.type === 'choice')) {
      const ids = [...new Set(mine.map(a => a.targetId))].sort((a, b) => (a ?? 0) - (b ?? 0))
      res.countsByTarget = ids.map((id) => {
        const of = mine.filter(a => a.targetId === id)
        return { targetId: id, counts: res.counts.map(c => ({ label: c.label, n: of.filter(a => (q.type === 'yesno' ? (a.value === 1 ? 'Ja' : a.value === 0 ? 'Nein' : '') : a.text) === c.label).length })) }
      })
    }
    if (q.type === 'person') {
      const m = new Map<number, number>()
      for (const a of mine) if (a.memberId != null) m.set(a.memberId, (m.get(a.memberId) ?? 0) + 1)
      res.votes = [...m.entries()].map(([memberId, n]) => ({ memberId, n })).sort((a, b) => b.n - a.n || a.memberId - b.memberId)
    }
    if (q.type === 'text' || q.type === 'person') {
      res.texts = mine.filter(a => a.text).map(a => ({ authorId: a.authorId, memberId: a.memberId, targetId: a.targetId, text: a.text }))
    }
    out.push(res)
  }
  return out
}

/* ------------------------------------------------------------------ Editor */

export interface AarQuestionInput {
  section: AarSection
  label: string
  hint: string
  type: AarQuestionType
  target: AarTarget
  required: boolean
  inStats: boolean
  restricted: boolean
  options: string[]
  conditions: AarConditions
  active: boolean
}

/** Prüft eine Frage aus dem Editor. Liefert den ersten Fehler oder null. */
export function aarQuestionError(q: AarQuestionInput, ctx: { selfId: number | null, questions: readonly Pick<AarQuestion, 'id' | 'type' | 'options' | 'conditions'>[], hasAnswers: boolean, oldType: AarQuestionType | null }): string | null {
  if (!q.label.trim()) return 'Bitte einen Fragetext eingeben.'
  if (q.label.trim().length > 255) return 'Der Fragetext ist zu lang (höchstens 255 Zeichen).'
  if (q.hint.length > 1000) return 'Der Hinweis ist zu lang (höchstens 1000 Zeichen).'
  if (ctx.hasAnswers && ctx.oldType && ctx.oldType !== q.type) return 'Zu dieser Frage gibt es schon Antworten – der Typ lässt sich nicht mehr ändern. Lege dafür eine neue Frage an.'
  if (q.type === 'choice') {
    const opts = q.options.map(o => o.trim()).filter(Boolean)
    if (opts.length < 2) return 'Eine Auswahl braucht mindestens zwei Optionen.'
    if (new Set(opts).size !== opts.length) return 'Jede Option nur einmal.'
    if (opts.some(o => o.length > 120)) return 'Optionen höchstens 120 Zeichen.'
  }
  /* „Person wählen“: Auswahl aus allen Teilnehmern oder aus der eigenen Gruppe (WUN-73); beliebig viele je Bogen */
  if (q.type === 'person' && !(AAR_PERSON_TARGETS as readonly string[]).includes(q.target)) return '„Person wählen“ geht nur mit Auswahl aus allen Teilnehmern oder aus der eigenen Gruppe.'
  if (q.section === 'candidate' && (q.target !== 'none' || q.type === 'person')) return 'In der Anwärter-Bewertung gibt es nur Fragen „Einmal je Bogen“ ohne Personenwahl.'
  const c = q.conditions.ifAnswer
  if (c) {
    if (c.questionId === ctx.selfId) return 'Eine Frage kann nicht von sich selbst abhängen.'
    const parent = ctx.questions.find(x => x.id === c.questionId)
    if (!parent) return 'Die Frage, von der diese abhängt, gibt es nicht.'
    if (parent.type !== 'yesno' && parent.type !== 'choice') return 'Abhängig machen geht nur von Ja/Nein- oder Auswahl-Fragen.'
    if (!c.values.length) return 'Bitte mindestens eine Antwort wählen, bei der die Frage erscheint.'
    /* Keine Kreise */
    let cur: number | null = c.questionId
    const seen = new Set<number>()
    while (cur != null) {
      if (cur === ctx.selfId || seen.has(cur)) return 'Die Abhängigkeit würde einen Kreis bilden.'
      seen.add(cur)
      cur = ctx.questions.find(x => x.id === cur)?.conditions.ifAnswer?.questionId ?? null
    }
  }
  return null
}

/** Text einer Antwort für Export und Akte */
export function answerText(q: Pick<AarQuestion, 'type'>, a: Pick<AarAnswer, 'value' | 'text' | 'memberId'>, nameOf: (id: number) => string): string {
  switch (q.type) {
    case 'scale': return a.value != null ? `${a.value}/5` : '–'
    case 'percent': return a.value != null ? `${a.value} %` : '–'
    case 'yesno': return a.value === 1 ? 'Ja' : a.value === 0 ? 'Nein' : '–'
    case 'choice':
    case 'text': return a.text || '–'
    case 'person': return a.memberId != null ? `${nameOf(a.memberId)}${a.text ? ` (${a.text})` : ''}` : '–'
  }
}
