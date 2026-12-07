import { DbWriteInput, runWrite } from '../../../../lib/db-write'

/** 06 Datenbank › SQL-Konsole im Schreibmodus: Probelauf (zurückgerollt) oder echte Änderung mit Vorher/Nachher */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, b => DbWriteInput.parse(b))
  return runService(() => runWrite(useDb(), actorOf(auth), body))
})
