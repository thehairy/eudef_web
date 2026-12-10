import { donationsView } from '../../lib/donations'

/** Spenden für Mitglieder (Schalter shop.donations): Ziel, Knöpfe, eigene Spenden */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return donationsView(useDb(), auth.memberId)
})
