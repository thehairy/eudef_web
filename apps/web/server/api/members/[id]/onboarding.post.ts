import { z } from 'zod'
import { setOnboardingStep } from '../../../lib/member-admin'

const Body = z.object({ stepId: z.number().int().positive(), done: z.boolean() })

/** Aufnahme-Checkliste abhaken (MG-08) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'member.onboard')
  const { stepId, done } = await readValidatedBody(event, Body.parse)
  await runService(() => setOnboardingStep(useDb(), actorOf(auth), idParam(event), stepId, done))
  return { ok: true }
})
