import { DbWriteModeInput, startWriteMode } from '../../../../lib/db-write'

/** 06 Datenbank › Schreibmodus für 15 Minuten starten, mit Grund (nur Personen auf der Freigabeliste) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, b => DbWriteModeInput.parse(b))
  return runService(() => startWriteMode(useDb(), actorOf(auth), body))
})
