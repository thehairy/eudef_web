import { listCtx, listKindOf, listOverview } from '../../../../../lib/arsenal-lists'

/** Neue Struktur: Klassen (bzw. Typen) einer Tabelle mit Anzahl Zeilen und Zusatzspalten */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])
  return runService(async () => {
    const kind = listKindOf(getRouterParam(event, 'kind'))
    return listOverview(await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser }), kind)
  })
})
