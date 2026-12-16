import { usedVehicleArms } from '../../../lib/briefing-arms'
import { listVehicles } from '../../../lib/catalog-vehicles'

/**
 * Fahrzeugkatalog für den Briefing-Baukasten (WUN-59); `canEdit` = darf Freitext „in den Katalog übernehmen“.
 * `used` je Fahrzeug: in Missionen schon eingetragene Bewaffnung (Vorschläge, WUN-71).
 */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const used = await usedVehicleArms(db)
  return { vehicles: (await listVehicles(db)).map(v => ({ ...v, used: used.get(v.id) ?? [] })), canEdit: auth.permissions.includes('catalog.edit') }
})
