import { safeRedirectPath } from '@eudef/domain'
import { buildAuthorizeUrl, isConfigured } from '../../lib/discord'

/**
 * „Mit Discord anmelden“: leitet zu Discord weiter.
 * Query: bleiben=1 („Angemeldet bleiben“), redirect=/portal/… (Rücksprung), pruefen=1 („Freischaltung erneut prüfen“).
 */
export default defineEventHandler(async (event) => {
  const cfg = await useDiscordConfig()
  if (!isConfigured(cfg)) return sendRedirect(event, '/login?status=nicht-eingerichtet', 302)

  const query = getQuery(event)
  let persistent = query.bleiben === '1'
  if (query.pruefen === '1') {
    // Erneute Prüfung: „Angemeldet bleiben“ der laufenden Sitzung übernehmen
    const auth = await getAuth(event)
    if (auth) persistent = auth.session.persistent
  }
  const state = startOAuthState(event, { persistent, redirect: safeRedirectPath(query.redirect) })
  return sendRedirect(event, buildAuthorizeUrl(cfg, { state, redirectUri: discordRedirectUri(event) }), 302)
})
