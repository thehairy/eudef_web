import { createDb, type Database } from '@eudef/db'

let instance: Database | undefined

/** Eine Drizzle-Instanz je Server-Prozess, Verbindung aus NUXT_DATABASE_URL. */
export function useDb(): Database {
  if (!instance) {
    const { databaseUrl } = useRuntimeConfig()
    instance = createDb({ url: databaseUrl }).db
  }
  return instance
}
