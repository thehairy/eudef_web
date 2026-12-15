import { depositView } from '../../../lib/credit-deposits'

/** Meine Bibliothek › Festgeld: Sätze heute, eigene Anlagen, Satzverlauf (hinter dem Feature-Schalter shop.credits) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return depositView(useDb(), auth.memberId)
})
