import { listCtx } from '../../../../lib/arsenal-lists'
import { loadoutOverview } from '../../../../lib/arsenal-loadouts'

/** Neue Struktur, Reiter Arsenale: Arsenale mit Notiz und Anzahl, Matrix Typ × Arsenal */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])
  return runService(async () => loadoutOverview(useDb(), await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser })))
})
