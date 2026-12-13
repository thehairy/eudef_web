/*
 * AAR Schritt 7: Anwärter-Bewertung. Ränge legen fest, ob ihre Inhaber nach einem Event bewertet werden (voller oder
 * vereinfachter Bogen), ob das Pflicht ist (Bewerter werden nach dem AAR automatisch angefragt) oder freiwillig (nur
 * auf Anfrage des Anwärters), wer bewerten darf und wie viele gewertete Events für die nächste Beförderung nötig sind.
 * Wer „Anwärter-Bewertungen prüfen“ hat, entscheidet je Event „zählt / zählt nicht“.
 */
import type { LeadSlot } from './aar-lead.ts'
import { type AarFormItem, type AarQuestion, sortQuestions } from './aar-questions.ts'

export type CandidateForm = 'full' | 'simple'
export const CANDIDATE_FORMS: readonly { key: CandidateForm | 'none', label: string }[] = [
  { key: 'none', label: 'Keine Bewertung' },
  { key: 'full', label: 'Voller Bogen' },
  { key: 'simple', label: 'Vereinfachter Bogen' },
]

/** Wer einen Anwärter bewerten darf bzw. automatisch angefragt wird */
export const CANDIDATE_REVIEWERS = ['mentor', 'main_zeus', 'zeus', 'platoon_lead', 'group_lead', 'participant'] as const
export type CandidateReviewerKind = (typeof CANDIDATE_REVIEWERS)[number]
export const CANDIDATE_REVIEWER_LABELS: Record<CandidateReviewerKind, string> = {
  mentor: 'Eigener Mentor',
  main_zeus: 'Hauptzeus',
  zeus: 'Jeder Zeus des Events',
  platoon_lead: 'Zugführung des Events',
  group_lead: 'Eigener Gruppenführer',
  participant: 'Jeder Teilnehmer (auf Anfrage)',
}

export interface CandidateRule {
  form: CandidateForm | 'none'
  /** Freiwillig: niemand wird automatisch angefragt */
  optional: boolean
  reviewers: CandidateReviewerKind[]
  required: CandidateReviewerKind[]
  /** Gewertete Events in diesem Rang für die nächste Beförderung (null = keine Vorgabe) */
  events: number | null
  /**
   * Bewertung nur, wenn der Anwärter im Event einen Slot mit einer dieser Rollen oder in einem dieser Bereiche gespielt
   * hat (WUN-55). Beide leer = keine Einschränkung. Zeus zählt nie als gespielter Slot.
   */
  roles: number[]
  areas: number[]
}

export const NO_CANDIDATE_RULE: CandidateRule = { form: 'none', optional: false, reviewers: [], required: [], events: null, roles: [], areas: [] }

const isKind = (k: unknown): k is CandidateReviewerKind => typeof k === 'string' && (CANDIDATE_REVIEWERS as readonly string[]).includes(k)

/** Regel aus den Spalten des Rangs (JSON kann alte oder fremde Werte enthalten) */
export function candidateRuleOf(r: { candidateForm: string, candidateOptional: boolean, candidateReviewers: unknown, candidateRequired: unknown, candidateEvents: number | null, candidateRoles?: unknown, candidateAreas?: unknown } | null | undefined): CandidateRule {
  if (!r || (r.candidateForm !== 'full' && r.candidateForm !== 'simple')) return NO_CANDIDATE_RULE
  const list = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter(isKind))] : [])
  const ids = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter((n): n is number => Number.isInteger(n) && n > 0))] : [])
  const reviewers = list(r.candidateReviewers)
  return {
    form: r.candidateForm,
    optional: r.candidateOptional,
    reviewers,
    /* Automatisch angefragt werden nur erlaubte Bewerter, und nur bei Pflicht */
    required: r.candidateOptional ? [] : list(r.candidateRequired).filter(k => reviewers.includes(k)),
    events: r.candidateEvents && r.candidateEvents > 0 ? r.candidateEvents : null,
    roles: ids(r.candidateRoles),
    areas: ids(r.candidateAreas),
  }
}

/** Fehlertext oder null für die Einstellung eines Rangs */
export function candidateRuleError(r: Omit<CandidateRule, 'roles' | 'areas'>): string | null {
  if (r.form === 'none') return null
  if (!r.reviewers.length) return 'Bitte mindestens eine Art Bewerter erlauben.'
  if (r.required.some(k => !r.reviewers.includes(k))) return 'Automatisch angefragt werden kann nur, wer auch bewerten darf.'
  if (r.events != null && (r.events < 1 || r.events > 99)) return 'Gewertete Events: 1 bis 99.'
  return null
}

/** Fragen des Anwärter-Bogens in der gewählten Variante, als Bogen mit einem Ziel je Frage */
export function candidateForm(questions: readonly AarQuestion[], form: CandidateForm): AarFormItem[] {
  return sortQuestions(questions)
    .filter(q => q.active && q.section === 'candidate' && (!q.conditions.candidateForms.length || q.conditions.candidateForms.includes(form)))
    .map(q => ({ question: q, targets: [{ id: null, name: '' }] }))
}

/** Lage eines Events für die Bewerter: Zeus (erster = Hauptzeus), Besetzung mit Führungsebene, Anwesende */
export interface CandidateEventCtx {
  zeus: readonly number[]
  slots: readonly LeadSlot[]
  present: ReadonlySet<number>
}

/** Wer in diesem Event als Bewerter dieser Art in Frage kommt (ohne den Anwärter selbst) */
export function reviewersOf(kind: CandidateReviewerKind, candidateId: number, mentorId: number | null, ev: CandidateEventCtx): number[] {
  const mine = ev.slots.find(x => x.memberId === candidateId)
  const pick: Record<CandidateReviewerKind, () => number[]> = {
    mentor: () => (mentorId != null ? [mentorId] : []),
    main_zeus: () => ev.zeus.slice(0, 1),
    zeus: () => [...ev.zeus],
    platoon_lead: () => ev.slots.filter(x => x.leadLevel === 'platoon').map(x => x.memberId),
    group_lead: () => (mine ? ev.slots.filter(x => x.group === mine.group && x.leadLevel === 'group').map(x => x.memberId) : []),
    participant: () => [...ev.present, ...ev.zeus],
  }
  const ids = pick[kind]()
  return [...new Set(ids)].filter(id => id !== candidateId)
}

/** Automatisch anzufragende Bewerter nach dem AAR: je Person die erste passende Art */
export function autoReviewers(rule: CandidateRule, candidateId: number, mentorId: number | null, ev: CandidateEventCtx): { reviewerId: number, kind: CandidateReviewerKind }[] {
  const out = new Map<number, CandidateReviewerKind>()
  for (const k of rule.required) for (const id of reviewersOf(k, candidateId, mentorId, ev)) if (!out.has(id)) out.set(id, k)
  return [...out].map(([reviewerId, kind]) => ({ reviewerId, kind }))
}

/** Alle, die der Anwärter in diesem Event anfragen darf, mit der ersten passenden Art */
export function allowedReviewers(rule: CandidateRule, candidateId: number, mentorId: number | null, ev: CandidateEventCtx): Map<number, CandidateReviewerKind> {
  const out = new Map<number, CandidateReviewerKind>()
  for (const k of rule.reviewers) for (const id of reviewersOf(k, candidateId, mentorId, ev)) if (!out.has(id)) out.set(id, k)
  return out
}

/**
 * Darf der Anwärter in diesem Event bewertet werden? Ohne Einschränkung immer; sonst nur mit einem gespielten Slot
 * (Zeus zählt nicht), dessen Rolle oder Bereich in der Regel steht.
 */
export function playedMatches(rule: Pick<CandidateRule, 'roles' | 'areas'>, candidateId: number, ev: Pick<CandidateEventCtx, 'slots'>): boolean {
  if (!rule.roles.length && !rule.areas.length) return true
  const mine = ev.slots.find(x => x.memberId === candidateId)
  if (!mine) return false
  return (mine.roleId != null && rule.roles.includes(mine.roleId)) || (mine.areaId != null && rule.areas.includes(mine.areaId))
}

/** Gruppengröße des Anwärters: Anwesende in seiner Gruppe (einschließlich ihm selbst) */
export function groupSizeOf(candidateId: number, ev: Pick<CandidateEventCtx, 'slots'>): number | null {
  const mine = ev.slots.find(x => x.memberId === candidateId)
  return mine ? ev.slots.filter(x => x.group === mine.group).length : null
}

/** Gewertete Events seit der letzten Beförderung (Event nach dem Stichtag, Prüfung „zählt“) */
export function countedEvents(verdicts: readonly { date: string, counts: boolean }[], lastPromotionOn: string | null): number {
  return verdicts.filter(v => v.counts && (!lastPromotionOn || v.date > lastPromotionOn)).length
}
