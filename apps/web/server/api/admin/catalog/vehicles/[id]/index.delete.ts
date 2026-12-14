import { removeVehicle } from '../../../../../lib/catalog-vehicles'

/** Fahrzeug aus dem Katalog entfernen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'catalog.edit')
  await runService(() => removeVehicle(useDb(), actorOf(auth), idParam(event)))
  return { ok: true }
})
