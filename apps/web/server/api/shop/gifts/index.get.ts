import { myGifts } from '../../../lib/shop-gifts'

/** Meine Bibliothek › Geschenke: erhaltene und verschenkte */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return myGifts(useDb(), auth.memberId)
})
