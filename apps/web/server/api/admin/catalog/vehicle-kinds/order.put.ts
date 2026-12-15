import { z } from 'zod'
import { orderVehicleKinds } from '../../../../lib/catalog-vehicles'
import { vehicleKindActor } from '../../../../utils/vehicle-kinds'

/** Reihenfolge der Fahrzeugarten (Auswahllisten, Filter) */
export default defineEventHandler(async (event) => {
  const actor = await vehicleKindActor(await requirePermission(event, 'catalog.edit'))
  const body = await readValidatedBody(event, z.object({ keys: z.array(z.string().max(16)).max(100) }).parse)
  await runService(() => orderVehicleKinds(useDb(), actor, body.keys))
  return { ok: true }
})
