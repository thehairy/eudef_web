import { clanWishAdmin } from '../../../lib/clan-wishes'

/** Adminpanel › Personal › Wunschwand: alle Wünsche und Einstellungen (Recht wishes.clan) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'wishes.clan')
  return clanWishAdmin(useDb(), viewerOf(auth))
})
