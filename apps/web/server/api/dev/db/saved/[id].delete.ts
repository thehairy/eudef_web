import { deleteSavedQuery } from '../../../../lib/db-console'

/** 06 Datenbank › SQL-Konsole: eigene gespeicherte Abfrage löschen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return runService(() => deleteSavedQuery(useDb(), actorOf(auth), idParam(event)))
})
