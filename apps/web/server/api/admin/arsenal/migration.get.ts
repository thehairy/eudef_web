import { arsenalMigrationStatus, requireArsenalLists } from '../../../lib/arsenal-migrate'

/** Arsenal › Umstellung auf Waffenklassen/Itemklassen/Arsenal: neue Tabellen und Zählvergleich je alter Tabelle */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])
  const db = useDb()
  return runService(async () => {
    await requireArsenalLists(db, { id: auth.memberId, isSuperuser: auth.card.isSuperuser })
    return arsenalMigrationStatus(db, useArmaEnv())
  })
})
