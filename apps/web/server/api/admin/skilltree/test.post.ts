import { z } from 'zod'
import { testSkilltree } from '../../../lib/skilltree'

const Body = z.object({ username: z.string().max(128).optional() })

/** Skilltree: Verbindung testen (Erreichbarkeit, Token und Fortschritt je Projekt) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'skilltree.manage')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => testSkilltree(useDb(), useSkilltreeEnv(), auth.memberId, body.username))
})
