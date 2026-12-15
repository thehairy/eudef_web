import { z } from 'zod'
import { addVehicleKind } from '../../../../lib/catalog-vehicles'
import { requireVehicleKindEdit } from '../../../../utils/vehicle-kinds'

/** Neue Fahrzeugart */
export default defineEventHandler(async (event) => {
  const actor = await requireVehicleKindEdit(event)
  const body = await readValidatedBody(event, z.object({ name: z.string().max(200) }).parse)
  return runService(() => addVehicleKind(useDb(), actor, body.name))
})
