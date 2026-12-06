import { createDb, type Database, describeDatabaseUrl } from '@eudef/db'

let instance: Database | undefined

/** Eine Drizzle-Instanz je Server-Prozess, Verbindung aus NUXT_DATABASE_URL. */
export function useDb(): Database {
  if (!instance) {
    const { databaseUrl } = useRuntimeConfig()
    // Ohne Passwort im Log; hilft, wenn das Hosting-Panel eine andere URL liefert als gedacht
    console.info(`[db] ${describeDatabaseUrl(String(databaseUrl))}`)
    instance = createDb({ url: databaseUrl }).db
  }
  return instance
}
