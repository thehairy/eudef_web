import { removeVehicleKindImage } from '../../../../../lib/catalog-vehicles'
import { kindParam, vehicleKindActor } from '../../../../../utils/vehicle-kinds'

/** Platzhalterbild entfernen: wieder das eingebaute bzw. neutrale Motiv */
export default defineEventHandler(async (event) => {
  const actor = await vehicleKindActor(await requirePermission(event, 'catalog.edit'))
  await runService(() => removeVehicleKindImage(useDb(), actor, kindParam(event)))
  return { ok: true }
})
