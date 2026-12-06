import { landingAdminData } from '../../../lib/landing'

/** 06.10 Landingpage: Entwurf, öffentliche Seite, Versionen und Prüfliste */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'landing.edit')
  return landingAdminData(useDb())
})
