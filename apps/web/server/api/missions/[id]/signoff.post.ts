import { z } from 'zod'
import { signOff } from '../../../lib/mission-actions'

const Body = z.object({ memberId: z.number().int().positive(), reason: z.string().max(512) })

/** Mitglied vom Manöver abmelden (Zeus, Missionsbauer, Verwaltung) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => signOff(useDb(), viewerOf(auth), idParam(event), body.memberId, body.reason))
  return { ok: true }
})
