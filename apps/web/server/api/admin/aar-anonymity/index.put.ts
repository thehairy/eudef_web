import { z } from 'zod'
import { AAR_ANONYMITY_MAX } from '@eudef/domain'
import { saveAarAnonymity } from '../../../lib/aar-credit'

const Body = z.object({ minCount: z.number().int().min(1).max(AAR_ANONYMITY_MAX) })

/** Anonyme Auswertung speichern (WUN-74) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'aar.questions')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveAarAnonymity(useDb(), actorOf(auth), body))
})
