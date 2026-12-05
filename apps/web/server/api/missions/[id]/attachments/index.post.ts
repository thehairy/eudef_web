import { z } from 'zod'
import { addAttachment } from '../../../../lib/briefing-attachments'

// Base64 von höchstens 3 MB (≈ 4 MB Text); die genaue Grenze prüft die Server-Funktion
const Body = z.object({ title: z.string().max(128).default(''), data: z.string().min(1).max(4_300_000) })

/** Briefing-Anlage hochladen (ME-33) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => addAttachment(useDb(), viewerOf(auth), idParam(event), { title: body.title, base64: body.data }))
})
