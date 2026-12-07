import { DbSavedInput, saveQuery } from '../../../../lib/db-console'

/** 06 Datenbank › SQL-Konsole: eigene gespeicherte Abfrage ändern (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, DbSavedInput.parse)
  return runService(() => saveQuery(useDb(), actorOf(auth), body, idParam(event)))
})
