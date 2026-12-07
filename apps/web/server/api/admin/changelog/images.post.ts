import { z } from 'zod'
import { uploadChangelogImage } from '../../../lib/changelog'

// Base64 von höchstens 3 MB (≈ 4 MB Text); die genaue Grenze prüft die Server-Funktion
const Body = z.object({ data: z.string().min(1).max(4_300_000).regex(/^[A-Za-z0-9+/=]+$/) })

/** Bild für eine Ausgabe hochladen (Titelbild oder Bild zu einem Punkt): PNG, JPG oder WebP bis 3 MB */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'changelog.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => uploadChangelogImage(useDb(), actorOf(auth), body.data))
})
