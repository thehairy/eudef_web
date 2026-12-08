import { loadWrites } from '../../../../../lib/db-write'

/** 06 Datenbank › Änderungen: die letzten 50 Änderungen mit Grund und Rückgängig (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return loadWrites(useDb(), actorOf(auth))
})
