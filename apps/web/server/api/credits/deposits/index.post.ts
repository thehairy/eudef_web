import { z } from 'zod'
import { DEPOSIT_LIMITS } from '@eudef/domain'
import { createDeposit } from '../../../lib/credit-deposits'

const Body = z.object({
  amount: z.number().int().min(1).max(DEPOSIT_LIMITS.amount),
  days: z.number().int().min(1).max(DEPOSIT_LIMITS.days),
  renew: z.boolean().default(false),
})

/** Festgeld anlegen: Betrag für eine Laufzeit sperren, Satz fest ab jetzt */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => createDeposit(useDb(), auth.memberId, body))
})
