import { z } from 'zod'
import { setMentor } from '../../../lib/candidates'

const Body = z.object({ mentorId: z.number().int().positive().nullable() })

/** Mentor zuweisen oder entfernen (Recht „Mentoren zuweisen“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'candidate.mentor')
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => setMentor(useDb(), viewerOf(auth), idParam(event), body.mentorId))
  return { ok: true }
})
