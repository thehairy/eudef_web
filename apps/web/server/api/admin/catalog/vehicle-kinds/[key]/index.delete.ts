import { removeVehicleKind } from '../../../../../lib/catalog-vehicles'
import { kindParam, vehicleKindActor } from '../../../../../utils/vehicle-kinds'

/** Fahrzeugart löschen (nur, wenn kein Katalog-Fahrzeug sie nutzt) */
export default defineEventHandler(async (event) => {
  const actor = await vehicleKindActor(await requirePermission(event, 'catalog.edit'))
  await runService(() => removeVehicleKind(useDb(), actor, kindParam(event)))
  return { ok: true }
})
