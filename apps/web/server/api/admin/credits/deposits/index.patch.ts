import { z } from 'zod'
import { DEPOSIT_EARLY, DEPOSIT_LIMITS, DEPOSIT_SOURCES } from '@eudef/domain'
import { saveDepositSettings } from '../../../../lib/credit-deposits'

const amount = z.number().int().min(0).max(DEPOSIT_LIMITS.amount)
const factor = z.number().min(0).max(DEPOSIT_LIMITS.factor)

const Body = z.object({
  enabled: z.boolean(),
  minAmount: z.number().int().min(1).max(DEPOSIT_LIMITS.amount),
  maxTotal: amount,
  maxCount: z.number().int().min(0).max(DEPOSIT_LIMITS.count),
  early: z.enum(DEPOSIT_EARLY),
  earlyFeePct: z.number().min(0).max(100),
  allowRenew: z.boolean(),
  tiers: z.array(z.object({ days: z.number().int().min(1).max(DEPOSIT_LIMITS.days), pct: z.number().min(0).max(DEPOSIT_LIMITS.pct) })).max(DEPOSIT_LIMITS.tiers),
  link: z.object({
    source: z.enum(DEPOSIT_SOURCES),
    direction: z.enum(['up', 'down']),
    strength: z.number().int().min(0).max(DEPOSIT_LIMITS.strength),
    min: factor,
    max: factor,
    excludeFromIndex: z.boolean(),
  }),
})

/** Festgeld-Einstellungen speichern (nur Superuser); laufende Anlagen behalten ihren Satz */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveDepositSettings(useDb(), actorOf(auth), body))
})
