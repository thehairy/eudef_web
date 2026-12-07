import { bingoAdmin } from '../../../lib/bingo'

/** Adminpanel › Portal & Rechte › Bingo: Einstellungen und Zahlen (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return bingoAdmin(useDb())
})
