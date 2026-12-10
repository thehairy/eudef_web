import { acceptGift } from '../../../../lib/shop-gifts'

/** Geschenk annehmen (Item: braucht Steam-Verknüpfung) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => acceptGift(useDb(), auth.memberId, idParam(event)))
})
