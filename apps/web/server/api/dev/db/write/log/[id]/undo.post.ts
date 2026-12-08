import { undoWrite } from '../../../../../../lib/db-write'

/** 06 Datenbank › Änderung zurücknehmen (Schreibmodus, nur wenn die Zeilen seither unverändert sind) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id < 1) throw createError({ statusCode: 400, message: 'Ungültige Nummer.' })
  return runService(() => undoWrite(useDb(), actorOf(auth), id))
})
