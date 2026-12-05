import { z } from 'zod'
import { setInsignia } from '../../../../lib/rank-admin'

/* Base64 ohne „data:“-Präfix; 1 MB Bild ≈ 1,4 MB Base64 */
const Body = z.object({ mime: z.string().max(32), data: z.string().max(1_450_000).regex(/^[A-Za-z0-9+/=]+$/) })

/** Rangabzeichen hochladen (AD-14): PNG, WebP, JPG oder SVG, max. 1 MB */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'ranks.edit')
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => setInsignia(useDb(), actorOf(auth), idParam(event), body.mime, body.data))
  return { ok: true }
})
