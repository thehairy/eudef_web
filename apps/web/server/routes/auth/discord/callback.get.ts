import { accessHome, describeDevice } from '@eudef/domain'
import { createSession, loadAccess, revokeSession, saveDiscordAccount, writeLoginLog } from '../../../lib/accounts'
import { DiscordError, exchangeCode, fetchGuildStatus, fetchUser, revokeToken, roleCheckEnabled } from '../../../lib/discord'

/**
 * Rückkehr von Discord. Jeder Fehler (abgelehnt, falscher State, Discord nicht erreichbar)
 * führt zu „Anmeldung abgebrochen“ mit „Erneut versuchen“ (ZK-07).
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const oauth = takeOAuthState(event, query.state)
  const aborted = () => sendRedirect(event, '/login?status=abgebrochen', 302)
  if (!oauth || typeof query.code !== 'string' || query.error) return aborted()

  const cfg = await useDiscordConfig()
  const db = useDb()
  let user, guild
  try {
    const token = await exchangeCode(cfg, query.code, discordRedirectUri(event))
    try {
      user = await fetchUser(cfg, token)
      guild = await fetchGuildStatus(cfg, token)
    }
    finally {
      await revokeToken(cfg, token)
    }
  }
  catch (error) {
    if (error instanceof DiscordError) {
      console.warn('[auth] Discord-Login fehlgeschlagen:', error.message)
      return aborted()
    }
    throw error
  }

  const now = new Date()
  await saveDiscordAccount(db, { discordId: user.id, name: user.name, username: user.username, ...guild }, now)
  const access = await loadAccess(db, user.id, { roleCheck: roleCheckEnabled(cfg) })

  // Alte Sitzung in diesem Browser ersetzen (kein Weiterverwenden einer fremden Sitzungs-ID)
  const previous = await getAuth(event)
  if (previous) await revokeSession(db, previous.session.idHash, now)

  const device = describeDevice(getHeader(event, 'user-agent'))
  const ip = requestIp(event)
  const session = await createSession(db, { discordId: user.id, memberId: access.memberId, persistent: oauth.persistent, device, ip }, now)
  setSessionCookie(event, session.token, oauth.persistent ? session.expiresAt : null)
  if (access.memberId !== null) await writeLoginLog(db, access.memberId, { device, ip }, now)

  const target = access.state === 'member' ? oauth.redirect : accessHome(access.state)
  return sendRedirect(event, target, 302)
})
