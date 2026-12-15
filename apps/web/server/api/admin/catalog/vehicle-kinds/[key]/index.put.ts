import { z } from 'zod'
import { renameVehicleKind } from '../../../../../lib/catalog-vehicles'
import { kindParam, requireVehicleKindEdit } from '../../../../../utils/vehicle-kinds'

/** Fahrzeugart umbenennen (Schlüssel bleibt) */
export default defineEventHandler(async (event) => {
  const actor = await requireVehicleKindEdit(event)
  const body = await readValidatedBody(event, z.object({ name: z.string().max(200) }).parse)
  await runService(() => renameVehicleKind(useDb(), actor, kindParam(event), body.name))
  return { ok: true }
})
