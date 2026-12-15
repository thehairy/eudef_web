import { z } from 'zod'
import { setVehicleKindImage } from '../../../../../lib/catalog-vehicles'
import { kindParam, requireVehicleKindEdit } from '../../../../../utils/vehicle-kinds'

// Base64 von höchstens 3 MB (≈ 4 MB Text); die genaue Grenze prüft die Server-Funktion
const Body = z.object({ data: z.string().min(1).max(4_300_000).regex(/^[A-Za-z0-9+/=]+$/) })

/** Platzhalterbild der Fahrzeugart: PNG, JPG oder WebP bis 3 MB */
export default defineEventHandler(async (event) => {
  const actor = await requireVehicleKindEdit(event)
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => setVehicleKindImage(useDb(), actor, kindParam(event), body.data))
  return { ok: true }
})
