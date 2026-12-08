import { z } from 'zod'
import { aarStatistics, STAT_RANGES, type StatRange } from '../../lib/aar-stats'

const Query = z.object({
  type: z.enum(['main_event', 'off_duty', 'drill', 'training']).default('main_event'),
  range: z.enum(Object.keys(STAT_RANGES) as [StatRange, ...StatRange[]]).default('12m'),
})

/**
 * 02.2 Statistik (für alle Mitglieder, Wunsch thehairy 08.12.2026): Events einer Art im Zeitraum, Missionsdauer,
 * Verlauf je Frage mit „in Statistik“, Verteilung der Auswahlfragen. Nur Mittelwerte, keine Namen. Vertrauliche
 * Fragen (Führungsbewertung, Personen) nur mit „Feedback mit Namen einsehen“, wie bisher auf der Adminseite.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const q = await getValidatedQuery(event, Query.parse)
  return aarStatistics(useDb(), { ...q, seeRestricted: auth.permissions.includes('feedback.view') })
})
