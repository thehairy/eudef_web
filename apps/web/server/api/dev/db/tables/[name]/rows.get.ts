import { parseDbFilters } from '@eudef/domain'
import { DbRowsQuery, loadRows, logQuery, useReadTarget } from '../../../../../lib/db-console'
import { DbConnectionParam } from '../../../../../lib/db-connections'

/** 06 Datenbank › Daten: eine Seite einer Tabelle mit Suche, Filtern und Sortierung; steht im Protokoll (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const name = String(getRouterParam(event, 'name') ?? '')
  const query = await getValidatedQuery(event, DbRowsQuery.parse)
  const db = useDb()
  const connection = DbConnectionParam.parse(getQuery(event).c)
  return runService(async () => {
    const res = await loadRows(await useReadTarget(connection), name, query, parseDbFilters(query.f))
    await logQuery(db, actorOf(auth), { kind: 'browse', statement: res.statement, tableName: name, rows: res.rows.length, durationMs: res.ms, connection })
    return res
  })
})
