import { listVehicles } from '../../../lib/catalog-vehicles'

/** Fahrzeugkatalog für den Briefing-Baukasten (WUN-59); `canEdit` = darf Freitext „in den Katalog übernehmen“ */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return { vehicles: await listVehicles(useDb()), canEdit: auth.permissions.includes('catalog.edit') }
})
