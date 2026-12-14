import { z } from 'zod'
import { updateVehicle } from '../../../../../lib/catalog-vehicles'
import { VehicleBody } from '../../../../../utils/vehicle-body'

/** Fahrzeug ändern */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'catalog.edit')
  const body = await readValidatedBody(event, z.object(VehicleBody).parse)
  await runService(() => updateVehicle(useDb(), actorOf(auth), idParam(event), body))
  return { ok: true }
})
