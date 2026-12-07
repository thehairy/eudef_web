import { DbEditInput, editRows } from '../../../../lib/db-write'
import { DbConnectionParam } from '../../../../lib/db-connections'

/** 06 Datenbank › Daten im Schreibmodus: Felder einer Zeile ändern, nur wenn die alten Werte noch stimmen */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, b => DbEditInput.parse(b))
  return runService(() => editRows(useDb(), actorOf(auth), body, new Date(), DbConnectionParam.parse(getQuery(event).c)))
})
