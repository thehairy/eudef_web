import { unlinkTeamspeak } from '../../../../lib/teamspeak/link'

/** 06.7: TeamSpeak-Verknüpfung eines Mitglieds lösen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'teamspeak.manage')
  return unlinkTeamspeak(useDb(), auth.memberId, idParam(event, 'memberId'))
})
