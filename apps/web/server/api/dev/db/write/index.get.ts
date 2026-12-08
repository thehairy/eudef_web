import { loadWriteAccess } from '../../../../lib/db-write'

/** 06 Datenbank › Schreiben: darf ich, läuft mein Schreibmodus, wer steht auf der Liste (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return loadWriteAccess(useDb(), actorOf(auth))
})
