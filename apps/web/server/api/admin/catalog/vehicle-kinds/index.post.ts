import { z } from 'zod'
import { addVehicleKind } from '../../../../lib/catalog-vehicles'
import { vehicleKindActor } from '../../../../utils/vehicle-kinds'

/** Neue Fahrzeugart */
export default defineEventHandler(async (event) => {
  const actor = await vehicleKindActor(await requirePermission(event, 'catalog.edit'))
  const body = await readValidatedBody(event, z.object({ name: z.string().max(200) }).parse)
  return runService(() => addVehicleKind(useDb(), actor, body.name))
})
