import { loadMissionSettings } from '../../../lib/mission-settings'

/** Adminpanel › Missionen › Einstellungen (mit „Alle Missionen verwalten“) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'mission.manage')
  return { settings: await loadMissionSettings(useDb()) }
})
