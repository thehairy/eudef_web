import { revokePlayerItem } from '../../../../lib/arsenal-tables'
import { requirePool } from '../../../../lib/arsenal-admin'

/** Spieler-Item entziehen (Zeile löschen) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id < 1) throw createError({ statusCode: 404, statusMessage: 'Unbekannter Eintrag' })
  return runService(async () => revokePlayerItem(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), id))
})
