import { z } from 'zod'
import { REGULATOR_LIMITS } from '@eudef/domain'
import { saveRegulators } from '../../../../lib/credit-regulators'

const pct = z.number().min(0).max(REGULATOR_LIMITS.pct)
const amount = z.number().int().min(0).max(REGULATOR_LIMITS.amount)

const Body = z.object({
  decay: z.object({ enabled: z.boolean(), pct, allowance: amount }).optional(),
  interest: z.object({ enabled: z.boolean(), pct, maxBalance: amount, cap: amount }).optional(),
  index: z.object({ productId: z.number().int().positive().nullable() }).optional(),
  autoPrice: z.object({ enabled: z.boolean(), maxStepPct: z.number().int().min(0).max(REGULATOR_LIMITS.step), roundTo: z.number().int().min(1).max(REGULATOR_LIMITS.roundTo) }).optional(),
  rebase: z.boolean().optional(),
})

/** Regler speichern: Verfall, Zinsen, Bezugs-Item (neu = Index 100), Preisautomatik (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveRegulators(useDb(), actorOf(auth), body))
})
