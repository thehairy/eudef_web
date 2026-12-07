import { z } from 'zod'
import { loadIncomingCounts, useReadTarget } from '../../../../../lib/db-console'
import { DbConnectionParam } from '../../../../../lib/db-connections'

const Query = z.object({ column: z.string().min(1).max(64), value: z.string().max(200) })

/** 06 Datenbank › Daten › Zeile: wie viele Zeilen anderer Tabellen auf diese Zeile zeigen (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const name = String(getRouterParam(event, 'name') ?? '')
  const query = await getValidatedQuery(event, Query.parse)
  return runService(async () => loadIncomingCounts(await useReadTarget(DbConnectionParam.parse(getQuery(event).c)), name, query.column, query.value))
})
