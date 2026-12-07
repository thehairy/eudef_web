import { z } from 'zod'
import { requestSkilltreeLink } from '../../../lib/skilltree'

const Body = z.object({ username: z.string().max(128) })

/** Konto: Verknüpfung mit dem eigenen Skilltree-Benutzernamen anfragen; ein Ausbilder bestätigt */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => requestSkilltreeLink(useDb(), useSkilltreeEnv(), auth.memberId, body.username))
})
