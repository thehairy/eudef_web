import { loadCalendarSettings } from '../../../lib/mission-calendar'

/** Missionen › Einstellungen › Missionsvorplanung: Freigabegrenze (lesen mit „Alle Missionen verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  if (!auth.card.isSuperuser && !auth.permissions.includes('mission.manage')) throw createError({ statusCode: 403, statusMessage: 'Keine Berechtigung' })
  return { settings: await loadCalendarSettings(useDb()) }
})
