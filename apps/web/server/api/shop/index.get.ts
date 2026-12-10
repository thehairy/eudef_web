import { shopView } from '../../lib/shop'

/** 08 Shop: sichtbare Produkte mit eigenem Stand (hinter dem Feature-Schalter shop.catalog) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return shopView(useDb(), auth.memberId)
})
