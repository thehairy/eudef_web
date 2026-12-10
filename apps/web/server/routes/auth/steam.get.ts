import { steamLoginUrl } from '@eudef/domain'
import { featureEnabled } from '../../lib/feature-flags'

/**
 * Konto › „Mit Steam verknüpfen“: leitet zur Steam-Anmeldung (OpenID 2.0) weiter. Nur für angemeldete Mitglieder und
 * solange der Feature-Schalter shop.arsenal für sie an ist. Die Rückkehr verarbeitet /auth/steam/callback.
 */
export default defineEventHandler(async (event) => {
  const auth = await getAuth(event)
  if (!auth || auth.state !== 'member' || auth.memberId === null) return sendRedirect(event, '/login?redirect=/portal/konto', 302)
  const member = await requireMember(event)
  if (!await featureEnabled(useDb(), 'shop.arsenal', { id: member.memberId, isSuperuser: member.card.isSuperuser })) {
    return sendRedirect(event, '/portal/konto?steam=aus', 302)
  }
  const state = startSteamState(event)
  return sendRedirect(event, steamLoginUrl({ endpoint: useSteamOpenIdEndpoint(), returnTo: steamReturnTo(event, state), realm: steamSiteBase(event) }), 302)
})
