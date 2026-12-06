import { myTeamspeak } from '../../../lib/teamspeak/link'

/** Konto: Stand der eigenen TeamSpeak-Verknüpfung (AN-05) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const res = await myTeamspeak(useDb(), useTsEnv(), auth.memberId)
  return { ...res, link: res.link && { ...res.link, uid: undefined } }
})
