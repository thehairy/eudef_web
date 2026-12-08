import { loadDbUsage } from '../../../lib/db-usage'

/** Entwicklerportal › 06 Datenbank (nur Superuser): Belegung, Wachstum, Migrationen und Tabellen; nur lesen */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return loadDbUsage(useDb())
})
