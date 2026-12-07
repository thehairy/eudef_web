import { loadSavedQueries } from '../../../../lib/db-console'
import { DbConnectionParam } from '../../../../lib/db-connections'

/** 06 Datenbank › SQL-Konsole: eigene und geteilte gespeicherte Abfragen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return loadSavedQueries(useDb(), actorOf(auth), DbConnectionParam.parse(getQuery(event).c))
})
