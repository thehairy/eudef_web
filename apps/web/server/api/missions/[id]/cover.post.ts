import { z } from 'zod'
import { setMissionCover } from '../../../lib/mission-cover'

// Base64 von höchstens 3 MB (≈ 4 MB Text); die genaue Grenze prüft die Server-Funktion
const Body = z.object({ data: z.string().min(1).max(4_300_000) })

/** Eigenes Missionsbild setzen (WUN-44), ersetzt ein vorhandenes */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setMissionCover(useDb(), viewerOf(auth), idParam(event), body.data))
})
