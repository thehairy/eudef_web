import { declineGift } from '../../../../lib/shop-gifts'

/** Geschenk ablehnen: der Schenker bekommt alles zurück */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => declineGift(useDb(), auth.memberId, idParam(event)))
})
