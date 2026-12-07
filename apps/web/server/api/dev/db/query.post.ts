import { DbQueryInput, runConsoleQuery, useReadTarget } from '../../../lib/db-console'

/** 06 Datenbank › SQL-Konsole: eine lesende Anweisung ausführen oder erklären; alles steht im Protokoll (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, DbQueryInput.parse)
  return runService(async () => runConsoleQuery(useDb(), await useReadTarget(), actorOf(auth), body))
})
