import { onlineForLinking } from '../../../lib/teamspeak/link'

/** Konto: Wer ist gerade auf dem TeamSpeak? (Name und Channel, zum Auswählen „Das bin ich“) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  setHeader(event, 'cache-control', 'no-store')
  return runService(() => onlineForLinking(useDb(), useTsEnv(), auth.memberId))
})
