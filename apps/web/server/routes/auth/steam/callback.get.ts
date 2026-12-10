import { checkSteamReturn, openIdParams } from '@eudef/domain'
import { featureEnabled } from '../../../lib/feature-flags'
import { ServiceError } from '../../../lib/member-admin'
import { confirmWithSteam, linkSteam } from '../../../lib/steam-link'

/**
 * Rückkehr von Steam. Reihenfolge: eigener state (Cookie), Form der Antwort (Anbieter, Rücksprung, Signatur-Felder),
 * dann Bestätigung durch Steam (check_authentication). Erst danach wird die SteamID64 gespeichert.
 * Ergebnis als ?steam=… auf der Kontoseite: verknuepft, unveraendert, abgebrochen, vergeben, fehler, aus.
 */
export default defineEventHandler(async (event) => {
  const done = (status: string) => sendRedirect(event, `/portal/konto?steam=${status}`, 302)
  const query = getQuery(event)
  const stateOk = takeSteamState(event, query.state)
  const auth = await getAuth(event)
  if (!auth || auth.state !== 'member' || auth.memberId === null) return sendRedirect(event, '/login?redirect=/portal/konto', 302)
  const member = await requireMember(event)
  const db = useDb()
  if (!await featureEnabled(db, 'shop.arsenal', { id: member.memberId, isSuperuser: member.card.isSuperuser })) return done('aus')
  if (!stateOk) return done('fehler')

  const endpoint = useSteamOpenIdEndpoint()
  const params = openIdParams(query)
  const check = checkSteamReturn(params, { endpoint, expectedReturnTo: steamReturnTo(event, String(query.state)) })
  if (!check.ok) return done(check.reason === 'cancelled' ? 'abgebrochen' : 'fehler')
  try {
    if (!await confirmWithSteam(params, endpoint)) return done('fehler')
  }
  catch (e) {
    console.warn('[auth] Steam-Bestätigung fehlgeschlagen:', e instanceof Error ? e.message : e)
    return done('fehler')
  }
  try {
    const res = await linkSteam(db, member.memberId, check.steamId)
    return done(res.changed ? 'verknuepft' : 'unveraendert')
  }
  catch (e) {
    if (e instanceof ServiceError && e.status === 409) return done('vergeben')
    throw e
  }
})
