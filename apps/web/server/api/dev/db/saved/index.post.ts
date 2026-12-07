import { DbSavedInput, saveQuery } from '../../../../lib/db-console'
import { DbConnectionParam } from '../../../../lib/db-connections'

/** 06 Datenbank › SQL-Konsole: Abfrage speichern, auf Wunsch für alle Superuser (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, DbSavedInput.parse)
  return runService(() => saveQuery(useDb(), actorOf(auth), body, undefined, DbConnectionParam.parse(getQuery(event).c)))
})
