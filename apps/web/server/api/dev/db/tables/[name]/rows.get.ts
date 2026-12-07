import { parseDbFilters } from '@eudef/domain'
import { DbRowsQuery, loadRows, logQuery, useReadTarget } from '../../../../../lib/db-console'

/** 06 Datenbank › Daten: eine Seite einer Tabelle mit Suche, Filtern und Sortierung; steht im Protokoll (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const name = String(getRouterParam(event, 'name') ?? '')
  const query = await getValidatedQuery(event, DbRowsQuery.parse)
  const db = useDb()
  return runService(async () => {
    const res = await loadRows(await useReadTarget(), name, query, parseDbFilters(query.f))
    await logQuery(db, actorOf(auth), { kind: 'browse', statement: res.statement, tableName: name, rows: res.rows.length, durationMs: res.ms })
    return res
  })
})
