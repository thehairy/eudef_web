/**
 * Rechenregel „Stunden“ (Entwicklerportal › 10 Rechenregeln): alles, was aus den Rohdaten einer Person ihre Stunden
 * macht. Rohdaten sind Teilnahmen (mit der beim AAR gespeicherten Gutschrift), Ausbildungsbuchungen, Altstunden,
 * besondere Zeiten, Bereiche mit Weitergaben und die Feedbackbögen (Zeitstaffel).
 *
 * Jede Version ist ein Satz reiner Funktionen mit derselben Form (HoursRule). Version 1 ist die Rechnung seit Phase 6
 * und AAR Schritt 2. Eine neue Version überschreibt nur, was sich ändert, z. B. `{ ...HOURS_V1, account: … }`.
 */
import type { AbortHours } from '../missions/aar.ts'
import { type AarCreditRule, type FeedbackCredit, type FeedbackCreditInput, feedbackCredit, scaledCredit } from '../missions/aar-credit.ts'
import type { EventType } from '../missions/event.ts'
import { type AccountInput, type AreaAccount, distributeHours, type DistributeHours, hoursAccount } from '../missions/hours.ts'

/** Rohdaten einer Teilnahme, aus denen eine Version die Gutschrift ohne Zeitstaffel bestimmt */
export interface ParticipationRaw {
  type: EventType
  /** Beim AAR gespeicherte Gutschrift: abweichende Stunden der Teilnahme, sonst die des Einsatzes */
  stored: number
  /** Dauer des Einsatzes ohne Faktor (null bei Altdaten) */
  durationHours: number | null
  /** Beginn und Ende des Einsatzes (null bei importierten Einsätzen ohne Uhrzeit) */
  startsAt: Date | null
  endsAt: Date | null
  /** Faktor aus dem AAR (null = kein AAR; importierte Einsätze haben den Standard 1, ihre Gutschrift kam aus der Liste) */
  factor: number | null
  /** Stundenregel bei Abbruch (null = nicht abgebrochen) */
  abort: AbortHours | null
  /** Kommen und Gehen (null = ab Beginn bzw. bis Ende) und ob die Zeit anteilig ist */
  arrivedAt: Date | null
  leftAt: Date | null
  partial: boolean
}

/** Summen im Stundennachweis */
export interface HoursTotals {
  /** Einsatzzeit ohne Weitergabe: jede Stunde einmal */
  operation: number
  /** Ausbildungszeit über alle Bereiche */
  training: number
  /** Einsatzzeit, die bis zum Feedback zurückgehalten wird */
  held: number
}

export interface HoursRule {
  /** Gutschrift einer Teilnahme ohne Zeitstaffel */
  participationCredit: (x: ParticipationRaw) => number
  /** Anteil der Gutschrift nach Zeitstaffel (Pflicht-Feedback) */
  feedbackCredit: (rule: AarCreditRule, x: FeedbackCreditInput, now: Date) => FeedbackCredit
  /** Gutschrift nach Staffel */
  scaledCredit: (credit: number, percent: number) => number
  /** Weitergabe eines Rohwerts auf die Bereiche (06.2); auch für +KI und die erwarteten Stunden je Slot */
  distribute: DistributeHours
  /**
   * Stundenkonto je Bereich: Einsatz-, Ausbildungs- und zurückgehaltene Zeit. `distribute` ist die Weitergabe derselben
   * Version (der Server übergibt `rule.distribute`), damit eine neue Weitergabe nicht zweimal geschrieben werden muss.
   */
  account: (input: AccountInput, distribute: DistributeHours) => Map<number, AreaAccount>
  /** Summen für den Stundennachweis */
  totals: (input: AccountInput, account: ReadonlyMap<number, AreaAccount>) => HoursTotals
}

const r2 = (n: number) => Math.round(n * 100) / 100

/** Summen wie im Stundennachweis seit Phase 6: Einsatzzeit ohne Weitergabe, Ausbildungszeit aus dem Konto */
export function hoursTotalsV1(input: AccountInput, account: ReadonlyMap<number, AreaAccount>): HoursTotals {
  return {
    operation: r2(input.legacy.reduce((x, l) => x + l.hours, 0)
      + input.participations.filter(p => !p.held).reduce((x, p) => x + p.credit, 0)
      + input.specials.filter(x => x.kind === 'operation').reduce((x, y) => x + y.hours, 0)),
    training: r2([...account.values()].reduce((x, a) => x + a.training, 0)),
    held: r2(input.participations.filter(p => p.held).reduce((x, p) => x + p.credit, 0)),
  }
}

/**
 * Version 1: gespeicherte AAR-Gutschrift, Zeitstaffel aus AAR Schritt 2, Weitergabe je Faktor (nicht verkettet) für
 * Altstunden, Teilnahmen und besondere Einsatzzeit, Ausbildungszeit ohne Weitergabe.
 */
export const HOURS_V1: HoursRule = {
  participationCredit: x => x.stored,
  feedbackCredit,
  scaledCredit,
  distribute: distributeHours,
  account: (input, distribute) => hoursAccount(input, distribute),
  totals: hoursTotalsV1,
}
