import { DbBundleQuery, loadBundle, logQuery, useReadTarget } from '../../../lib/db-console'
import { DbConnectionParam } from '../../../lib/db-connections'

/** 06 Datenbank › Datensatz: eine Zeile mit allem, was per Fremdschlüssel daran hängt; steht im Protokoll (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const query = await getValidatedQuery(event, DbBundleQuery.parse)
  const db = useDb()
  const connection = DbConnectionParam.parse(getQuery(event).c)
  return runService(async () => {
    const res = await loadBundle(await useReadTarget(connection), query.table, query.id)
    const rows = res.groups.reduce((n, g) => n + g.rows.length, 1)
    await logQuery(db, actorOf(auth), {
      kind: 'bundle',
      statement: `Datensatz ${res.root.table} ${res.root.key} = ${res.root.id}`,
      tableName: res.root.table,
      rows,
      durationMs: res.ms,
      connection,
      note: `${res.groups.length} Tabellen, ${res.statements} Abfragen${res.skipped.length ? `, ${res.skipped.length} über der Grenze` : ''}`,
    })
    return res
  })
})
