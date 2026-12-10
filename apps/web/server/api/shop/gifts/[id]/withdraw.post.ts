import { withdrawGift } from '../../../../lib/shop-gifts'

/** Eigenes offenes Geschenk zurückziehen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => withdrawGift(useDb(), auth.memberId, idParam(event)))
})
