import { setMissionCover } from '../../../lib/mission-cover'

/** Missionsbild entfernen (WUN-44): wieder Kartenbild */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => setMissionCover(useDb(), viewerOf(auth), idParam(event), null))
})
