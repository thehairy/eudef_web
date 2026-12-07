import { loadSavedQueries } from '../../../../lib/db-console'

/** 06 Datenbank › SQL-Konsole: eigene und geteilte gespeicherte Abfragen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return loadSavedQueries(useDb(), actorOf(auth))
})
