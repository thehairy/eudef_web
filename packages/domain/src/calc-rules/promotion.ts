/**
 * Rechenregel „Beförderung“ (Entwicklerportal › 10 Rechenregeln): was aus den Stunden einer Person, dem Stichtag der
 * letzten Beförderung, der Rangtabelle und den Rangsperren den Beförderungsstand macht, dazu die Ø Missionsdauer
 * (Grundlage der Mindest- und Regulärzeit) und die Wechselregeln der Laufbahnen.
 *
 * Die Stunden selbst kommen aus der Rechenregel „Stunden“; +KI nutzt deren Weitergabe. Version 1 ist die Rechnung
 * seit Phase 7. Eine neue Version überschreibt nur, was sich ändert, z. B. `{ ...PROMOTION_V1, step: … }`.
 */
import type { AreaInfo, DistributeHours } from '../missions/hours.ts'
import { careerReadiness, type PromotionInfo, promotionInfo, type PromotionInfoInput } from '../promotion.ts'
import { type DurationSample, type MissionStats, missionStats, rankDays } from '../rank-times.ts'

/** Eingaben für +KI: Teilnahmen mit Gutschrift (nach Zeitstaffel) und die Weitergabe der Rechenregel „Stunden“ */
export interface PromotionStepInput {
  /** Stichtag der letzten Beförderung (ISO-Tag); null = keiner, dann gibt es kein +KI */
  lastPromotionOn: string | null
  participations: readonly { date: string, areaId: number, credit: number, held: boolean }[]
  areas: readonly AreaInfo[]
  /** Bereich Kern-Infanterie (06.2, festgehalten in promotionAreas) */
  kiAreaId: number | null
  distribute: DistributeHours
}

export interface PromotionRule {
  /** Ø Missionsdauer aus allen Einsätzen */
  missionStats: (ops: readonly DurationSample[]) => MissionStats
  /** Mindest- und Regulärzeit eines Rangs (der Server reicht sie an `info` weiter) */
  rankDays: typeof rankDays
  /** +KI: KI-Anteil der Einsatzzeit seit der letzten Beförderung */
  step: (input: PromotionStepInput) => number | null
  /** Voraussetzungen und Status der nächsten Beförderung */
  info: (input: PromotionInfoInput) => PromotionInfo
  /** Laufbahnen, deren Wechselregeln erfüllt sind */
  careerReadiness: typeof careerReadiness
}

/** +KI seit Phase 7: Teilnahmen nach dem Stichtag (nicht am Stichtag), ohne zurückgehaltene, KI-Anteil nach Weitergabe */
export function promotionStepV1(input: PromotionStepInput): number | null {
  if (!input.lastPromotionOn) return null
  let step = 0
  for (const x of input.participations) {
    if (x.held || !(x.date > input.lastPromotionOn)) continue
    if (input.kiAreaId != null) step += input.distribute(input.areas, x.areaId, x.credit).get(input.kiAreaId) ?? 0
  }
  return Math.round(step * 100) / 100
}

/** Version 1: Rechnung seit Phase 7 (Demo `promoInfo`, `missionStats`, `rankDays`, `lbReady`) */
export const PROMOTION_V1: PromotionRule = {
  missionStats,
  rankDays,
  step: promotionStepV1,
  info: promotionInfo,
  careerReadiness,
}
