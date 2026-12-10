import { arsenalOverview } from '../../../lib/arsenal-admin'

/** Adminpanel › Missionen › Arsenal: Verbindung, Einrichtung, Rang-Abgleich, Zuordnung Rang → Zahl */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])
  return runService(() => arsenalOverview(useDb(), useArmaEnv(), { canEdit: auth.permissions.includes('arsenal.edit'), isSuperuser: auth.card.isSuperuser }))
})
