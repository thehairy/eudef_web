import { myMilestones } from '../../lib/credit-rules'

/** Eigener Fortschritt bei den Meilenstein-Regeln (hinter dem Feature-Schalter shop.credits) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return myMilestones(useDb(), auth.memberId)
})
