import { clanWishTop } from '../../lib/clan-wishes'

/** Dashboard-Karte „Gerade gewünscht“: meistunterstützte offene Wünsche */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return clanWishTop(useDb(), viewerOf(auth))
})
