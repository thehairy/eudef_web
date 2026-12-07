import { z } from 'zod'
import { skilltreeDisplayToken } from '../../../lib/skilltree'

const Query = z.object({ project: z.string().trim().min(1).max(128) })

/**
 * „Authenticator“ der eingebetteten Lernansicht (skills-client-js): liefert `{ access_token }` für das eigene,
 * bestätigte Skilltree-Konto im angefragten Projekt. Wird bei jedem Ablauf neu geholt, darum nicht zwischenspeichern.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const { project } = await getValidatedQuery(event, Query.parse)
  setResponseHeader(event, 'cache-control', 'no-store')
  return runService(() => skilltreeDisplayToken(useDb(), useSkilltreeEnv(), auth.memberId, project))
})
