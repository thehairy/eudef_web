import { removeVehicleKindImage } from '../../../../../lib/catalog-vehicles'
import { kindParam, requireVehicleKindEdit } from '../../../../../utils/vehicle-kinds'

/** Platzhalterbild entfernen: wieder das eingebaute bzw. neutrale Motiv */
export default defineEventHandler(async (event) => {
  const actor = await requireVehicleKindEdit(event)
  await runService(() => removeVehicleKindImage(useDb(), actor, kindParam(event)))
  return { ok: true }
})
