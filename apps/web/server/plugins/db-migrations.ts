import { recordSeenMigrations } from '../lib/db-usage'

/**
 * Entwicklerportal › 06 Datenbank: beim Start festhalten, welche Migrationen neu eingespielt sind (app.cjs spielt sie
 * direkt vor dem Start ein). So zeigt die Seite, wann und mit welchem Stand eine Migration kam. Ein Fehler hält den
 * Start nicht auf; der Tagesjob db:snapshot holt es nach.
 */
export default defineNitroPlugin(() => {
  void recordSeenMigrations(useDb()).catch(e => console.warn(`[db] Migrationen nicht festgehalten: ${(e as Error).message}`))
})
