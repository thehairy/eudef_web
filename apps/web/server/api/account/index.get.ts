import { activeSessions, confirmedDiscordLink, loadSettings, loginHistory } from '../../lib/accounts'
import { myDeletionState } from '../../lib/privacy'

/** Kontoseite: Discord-Verknüpfung, Sitzungen, Anmelde-Protokoll, Einstellungen, offener Löschauftrag (auch für Entlassene, ZK-13) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event, ['member', 'discharged'])
  const db = useDb()
  const [link, sessions, logins, settings, deletion] = await Promise.all([
    confirmedDiscordLink(db, auth.memberId),
    activeSessions(db, auth.discordId),
    loginHistory(db, auth.memberId),
    loadSettings(db, auth.memberId),
    myDeletionState(db, auth.memberId),
  ])
  return {
    discord: link && { id: link.discordId, name: link.name, since: link.since },
    sessions: sessions.map(({ idHash, ...rest }) => ({ ...rest, current: idHash === auth.session.idHash })),
    logins,
    settings,
    deletion,
  }
})
