import { clanWishWall } from '../../lib/clan-wishes'

/** Wunschwand: alle sichtbaren Wünsche mit +1, Kommentaren und Antworten (alle Mitglieder) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return clanWishWall(useDb(), viewerOf(auth))
})
