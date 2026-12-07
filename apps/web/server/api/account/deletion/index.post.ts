import { z } from 'zod'
import { requestDeletion } from '../../../lib/privacy'

const Body = z.object({ keepGallery: z.boolean().default(false) }).default({ keepGallery: false })

/** Löschung der eigenen Daten beauftragen (DS-04); die Rückfrage stellt die Oberfläche. Galerie-Bilder nur mit Haken behalten. */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event, ['member', 'discharged'])
  const body = await readValidatedBody(event, b => Body.parse(b ?? undefined))
  await runService(() => requestDeletion(useDb(), auth.memberId, new Date(), body))
  return { ok: true }
})
