/*
 * Journal der Migrationen (migrations/meta/_journal.json) zum Einbauen in den Server-Build. Entwicklerportal › 06
 * Datenbank vergleicht es mit __drizzle_migrations. Bewusst als Import und nicht zur Laufzeit von der Platte gelesen:
 * Im Paket für das Webhosting liegt der Ordner migrations an anderer Stelle (db/migrations neben app.cjs), der
 * Import landet dagegen fest im Server-Bundle und passt immer zum Code, der läuft. Nur für Bundler (Nitro, Vitest):
 * Node selbst lädt JSON nur mit Import-Attribut, das ältere esbuild-Fassungen nicht verstehen.
 */
import journal from '../migrations/meta/_journal.json'

export interface MigrationJournalEntry {
  idx: number
  tag: string
  /** Zeitstempel der Migration; Drizzle schreibt ihn beim Einspielen als created_at */
  when: number
}

export const MIGRATION_JOURNAL: readonly MigrationJournalEntry[] = journal.entries.map(e => ({ idx: e.idx, tag: e.tag, when: e.when }))
