import { revokeOtherSessions } from '../../../lib/accounts'

/** „Auf allen anderen Geräten abmelden“ (ZK-16) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event, ['member', 'discharged'])
  const revoked = await revokeOtherSessions(useDb(), auth.discordId, auth.session.idHash)
  return { revoked }
})
