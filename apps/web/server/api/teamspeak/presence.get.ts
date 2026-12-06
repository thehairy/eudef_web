import { teamspeakPresence } from '../../lib/teamspeak/presence'

/** 01 Dashboard: Wer ist auf dem TeamSpeak, wer im Einsatz (In-Game-Channels)? Nur für Freigeschaltete. */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  setHeader(event, 'cache-control', 'no-store')
  return teamspeakPresence(useDb(), useTsEnv())
})
