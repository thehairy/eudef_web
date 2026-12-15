import { z } from 'zod'
import { renameVehicleKind } from '../../../../../lib/catalog-vehicles'
import { kindParam, vehicleKindActor } from '../../../../../utils/vehicle-kinds'

/** Fahrzeugart umbenennen (Schlüssel bleibt) */
export default defineEventHandler(async (event) => {
  const actor = await vehicleKindActor(await requirePermission(event, 'catalog.edit'))
  const body = await readValidatedBody(event, z.object({ name: z.string().max(200) }).parse)
  await runService(() => renameVehicleKind(useDb(), actor, kindParam(event), body.name))
  return { ok: true }
})
