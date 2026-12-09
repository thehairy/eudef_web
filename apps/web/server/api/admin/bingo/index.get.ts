import { bingoAdmin } from '../../../lib/bingo'

/** Adminpanel › Portal & Rechte › Bingo: Einstellungen und Zahlen (Superuser und Recht bingo.manage) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'bingo.manage')
  return bingoAdmin(useDb())
})
