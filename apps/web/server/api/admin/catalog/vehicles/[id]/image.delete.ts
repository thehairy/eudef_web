import { removeVehicleImage } from '../../../../../lib/catalog-vehicles'

/** Fahrzeugbild entfernen (danach Motiv nach Art) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'catalog.edit')
  await runService(() => removeVehicleImage(useDb(), actorOf(auth), idParam(event)))
  return { ok: true }
})
