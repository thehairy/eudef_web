import { z } from 'zod'
import { setVehicleImage } from '../../../../../lib/catalog-vehicles'

// Base64 von höchstens 3 MB (≈ 4 MB Text); die genaue Grenze prüft die Server-Funktion
const Body = z.object({ data: z.string().min(1).max(4_300_000).regex(/^[A-Za-z0-9+/=]+$/) })

/** Fahrzeugbild hochladen: PNG, JPG oder WebP bis 3 MB */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'catalog.edit')
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => setVehicleImage(useDb(), actorOf(auth), idParam(event), body.data))
  return { ok: true }
})
