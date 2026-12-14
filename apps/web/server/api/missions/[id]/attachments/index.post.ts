import { z } from 'zod'
import { addAttachment } from '../../../../lib/briefing-attachments'
import { featureEnabled } from '../../../../lib/feature-flags'

// Base64 von höchstens 10 MB (≈ 13,4 MB Text); die genaue Grenze je Typ prüft die Server-Funktion
const Body = z.object({ title: z.string().max(128).default(''), name: z.string().max(255).default(''), data: z.string().min(1).max(14_000_000) })

/** Briefing-Anlage hochladen (ME-33): Bild oder Dokument (WUN-60) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  // Dokumente nur mit Schalter briefing.reading (WUN-60), sonst wie bisher nur Bilder
  const docs = await featureEnabled(useDb(), 'briefing.reading', { id: auth.memberId, isSuperuser: auth.card.isSuperuser })
  return runService(() => addAttachment(useDb(), viewerOf(auth), idParam(event), { title: body.title, name: body.name, base64: body.data, docs }))
})
