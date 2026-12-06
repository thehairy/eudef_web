import { unlinkTeamspeak } from '../../../lib/teamspeak/link'

/** Konto: TeamSpeak-Verknüpfung lösen; die Servergruppen entzieht der nächste Abgleich */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return unlinkTeamspeak(useDb(), auth.memberId, auth.memberId)
})
