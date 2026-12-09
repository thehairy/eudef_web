import { creditsSummary } from '../../lib/credits'

/** Kontostand für die Kopfleiste (hinter dem Feature-Schalter shop.credits) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return creditsSummary(useDb(), auth.memberId)
})
