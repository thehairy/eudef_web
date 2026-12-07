import { DbWriteInput, runWrite } from '../../../../lib/db-write'
import { DbConnectionParam } from '../../../../lib/db-connections'

/** 06 Datenbank › SQL-Konsole im Schreibmodus: Probelauf (zurückgerollt) oder echte Änderung mit Vorher/Nachher */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, b => DbWriteInput.parse(b))
  return runService(() => runWrite(useDb(), actorOf(auth), body, new Date(), DbConnectionParam.parse(getQuery(event).c)))
})
