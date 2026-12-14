import { z } from 'zod'
import { addVehicle } from '../../../../lib/catalog-vehicles'
import { VehicleBody } from '../../../../utils/vehicle-body'

/** Fahrzeug anlegen (auch „In den Katalog übernehmen“ aus dem Briefing) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'catalog.edit')
  const body = await readValidatedBody(event, z.object(VehicleBody).parse)
  return runService(() => addVehicle(useDb(), actorOf(auth), body))
})
