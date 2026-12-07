/**
 * Ausfüllpflicht mit Zeitstaffel (AAR Schritt 2): Wer seinen Feedbackbogen spät abgibt, bekommt nur einen Teil der
 * Gutschrift. Die Staffel zählt ab Veröffentlichung des AAR in Kalendertagen (Berlin, bis 23:59 Uhr des letzten
 * Tages). Solange der Hauptschalter aus ist (Testphase), wird nichts zurückgehalten und alles voll gutgeschrieben.
 */
import { berlinDate, fromBerlin, parseIsoDate } from '../time.ts'
import type { EventType } from './event.ts'

export const AAR_CREDIT_SETTING = 'aarCredit'

export interface AarCreditTier {
  /** bis einschließlich Tag N nach der Veröffentlichung */
  days: number
  percent: number
}

export interface AarCreditRule {
  /** Hauptschalter: aus = Testphase, keine Zurückhaltung, volle Gutschrift */
  active: boolean
  /** Seit wann der Schalter an ist (ISO); die Staffel gilt nur für AARs, die danach veröffentlicht wurden */
  since: string | null
  tiers: AarCreditTier[]
  /** Nach der letzten Stufe oder nie abgegeben */
  final: number
}

export const DEFAULT_AAR_CREDIT: AarCreditRule = {
  active: false,
  since: null,
  tiers: [{ days: 7, percent: 100 }, { days: 14, percent: 75 }, { days: 21, percent: 50 }],
  final: 0,
}

/** Eventarten, bei denen der Bogen immer Pflicht ist; bei den anderen entscheidet, wer den AAR erstellt */
export const FEEDBACK_ALWAYS_REQUIRED: readonly EventType[] = ['main_event', 'drill']

/** Standard für den Haken „Feedback ist Pflicht“ beim Erstellen des AAR */
export function feedbackRequiredDefault(type: EventType): boolean {
  return type !== 'off_duty'
}

const clampPct = (n: unknown) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)))

/** Gespeicherte Einstellung säubern: Stufen aufsteigend nach Tagen, Tage 1–365, Prozent 0–100, höchstens 10 Stufen */
export function normalizeAarCredit(raw: unknown): AarCreditRule {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<AarCreditRule>
  const tiers = Array.isArray(r.tiers)
    ? r.tiers
        .map(t => ({ days: Math.round(Number(t?.days)), percent: clampPct(t?.percent) }))
        .filter(t => Number.isFinite(t.days) && t.days >= 1 && t.days <= 365)
        .sort((a, b) => a.days - b.days)
        .filter((t, i, all) => i === 0 || all[i - 1]!.days !== t.days)
        .slice(0, 10)
    : DEFAULT_AAR_CREDIT.tiers
  const since = typeof r.since === 'string' && !Number.isNaN(Date.parse(r.since)) ? r.since : null
  return {
    active: r.active === true,
    since: r.active === true ? since : null,
    tiers: tiers.length ? tiers : DEFAULT_AAR_CREDIT.tiers,
    final: r.final == null ? DEFAULT_AAR_CREDIT.final : clampPct(r.final),
  }
}

/** Fehler in einer Staffel für den Editor, sonst null */
export function aarCreditError(rule: AarCreditRule): string | null {
  if (!rule.tiers.length) return 'Mindestens eine Stufe angeben.'
  for (let i = 1; i < rule.tiers.length; i++) {
    if (rule.tiers[i]!.days <= rule.tiers[i - 1]!.days) return 'Die Tage müssen von Stufe zu Stufe steigen.'
    if (rule.tiers[i]!.percent > rule.tiers[i - 1]!.percent) return 'Eine spätere Stufe darf nicht mehr Prozent geben als eine frühere.'
  }
  if (rule.final > rule.tiers[rule.tiers.length - 1]!.percent) return 'Der Endwert darf nicht über der letzten Stufe liegen.'
  return null
}

/** Ende von Stufe `days`: 23:59:59 Uhr (Berlin) am N-ten Kalendertag nach der Veröffentlichung */
export function tierEnd(publishedAt: Date, days: number): Date {
  const d = parseIsoDate(berlinDate(publishedAt))!
  const last = new Date(Date.UTC(d.year, d.month - 1, d.day + days))
  return new Date(fromBerlin({ year: last.getUTCFullYear(), month: last.getUTCMonth() + 1, day: last.getUTCDate(), hour: 23, minute: 59 }).getTime() + 59_999)
}

/** Stufe zum Zeitpunkt `at`: Prozent und Ende der Stufe (null = nach der letzten Stufe, es gilt der Endwert) */
export function tierAt(rule: AarCreditRule, publishedAt: Date, at: Date): { percent: number, until: Date | null, next: number | null } {
  for (let i = 0; i < rule.tiers.length; i++) {
    const t = rule.tiers[i]!
    const until = tierEnd(publishedAt, t.days)
    if (at.getTime() <= until.getTime()) return { percent: t.percent, until, next: rule.tiers[i + 1]?.percent ?? rule.final }
  }
  return { percent: rule.final, until: null, next: null }
}

/** Gilt die Staffel für diesen AAR? Nur mit Hauptschalter an, Pflicht-Feedback und Veröffentlichung nach dem Einschalten */
export function staffelApplies(rule: AarCreditRule, a: { required: boolean, publishedAt: Date | null }): boolean {
  return rule.active && a.required && !!a.publishedAt && !!rule.since && a.publishedAt.getTime() >= Date.parse(rule.since)
}

export interface FeedbackCreditInput {
  required: boolean
  publishedAt: Date | null
  /** Abgabe des Bogens (null = noch nicht abgegeben) */
  submittedAt: Date | null
  /** Bei der Abgabe festgeschriebener Prozentsatz (null = keine Staffel bei der Abgabe) */
  percent: number | null
  /** Gutschrift ohne Staffel; 0 = es gibt nichts gutzuschreiben */
  credit: number
}

export interface FeedbackCredit {
  /** Zeit wartet auf den Bogen */
  held: boolean
  /** Anteil der Gutschrift (bei `held` der Anteil, wenn jetzt abgegeben würde) */
  percent: number
  /** Ende der laufenden Stufe, solange `held` */
  until: Date | null
  /** Prozent der nächsten Stufe, solange `held` */
  next: number | null
}

/**
 * Anteil der Gutschrift einer Person an einem Event. Ohne Staffel (Testphase, kein Pflicht-Feedback, alter AAR) immer
 * 100 %. Mit Staffel: abgegeben = festgeschriebener Prozentsatz; offen = zurückgehalten, bis die letzte Stufe abläuft,
 * danach der Endwert.
 */
export function feedbackCredit(rule: AarCreditRule, x: FeedbackCreditInput, now: Date): FeedbackCredit {
  const full = { held: false, percent: 100, until: null, next: null }
  if (!(x.credit > 0) || !staffelApplies(rule, x)) return full
  if (x.submittedAt) return { ...full, percent: x.percent ?? tierAt(rule, x.publishedAt!, x.submittedAt).percent }
  const t = tierAt(rule, x.publishedAt!, now)
  if (!t.until) return { ...full, percent: rule.final }
  return { held: true, percent: t.percent, until: t.until, next: t.next }
}

/** Gutschrift nach Staffel, auf 2 Stellen gerundet */
export function scaledCredit(credit: number, percent: number): number {
  return Math.round(credit * percent) / 100
}
