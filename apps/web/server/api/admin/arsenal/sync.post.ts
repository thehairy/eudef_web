import { syncArsenalNow } from '../../../lib/arsenal-admin'

/** „Jetzt abgleichen“: Rang-Abgleich sofort, ohne Wartezeit nach Fehlern */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  return runService(() => syncArsenalNow(useDb(), useArmaEnv(), actorOf(auth)))
})
