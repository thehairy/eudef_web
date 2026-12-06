import { discordMissionStatus } from '../../../lib/discord-announce'

/** Discord-Stand der Mission für den Knopf „Server offen“ */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  return discordMissionStatus(useDb(), idParam(event))
})
