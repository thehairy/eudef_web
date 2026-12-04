import { revokeSession } from '../../lib/accounts'

export default defineEventHandler(async (event) => {
  const auth = await getAuth(event)
  if (auth) await revokeSession(useDb(), auth.session.idHash)
  clearSessionCookie(event)
  return { ok: true }
})
