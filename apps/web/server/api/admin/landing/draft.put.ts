import { z } from 'zod'
import { saveLandingDraft } from '../../../lib/landing'

// Die Form prüft normalizeLandingPage; hier nur Grenzen gegen übergroße Anfragen
const Body = z.object({ page: z.object({ blocks: z.array(z.unknown()).max(40) }).passthrough() })

/** 06.10 Entwurf speichern (Autosave) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'landing.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveLandingDraft(useDb(), actorOf(auth), body.page))
})
