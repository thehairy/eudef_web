import { z } from 'zod'
import { aarStatistics, STAT_RANGES, type StatRange } from '../../lib/aar-stats'

const Query = z.object({
  type: z.enum(['main_event', 'off_duty', 'drill', 'training']).default('main_event'),
  range: z.enum(Object.keys(STAT_RANGES) as [StatRange, ...StatRange[]]).default('12m'),
})

/**
 * AAR-Statistik (Adminpanel › Missionen › AAR-Statistik, Recht „Feedback mit Namen einsehen“): Events einer Art im
 * Zeitraum, Verlauf je Frage mit „in Statistik“, Verteilung der Auswahlfragen. Nur Mittelwerte, keine Namen.
 */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'feedback.view')
  const q = await getValidatedQuery(event, Query.parse)
  return aarStatistics(useDb(), q)
})
