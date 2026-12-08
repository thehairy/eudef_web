import { PassThrough } from 'node:stream'
import { createGzip } from 'node:zlib'
import { assertCanBackup, recordBackup, writeBackup } from '../../../../lib/db-backup'

let running = false

/**
 * Entwicklerportal: ganze Portal-Datenbank als SQL-Datei (gzip) herunterladen, z. B. vor einem Deploy mit Migration.
 * Nur Personen auf der Schreib-Liste der Datenbank (leer = alle Superuser), immer nur eine Sicherung gleichzeitig.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const db = useDb()
  const actor = actorOf(auth)
  await runService(() => assertCanBackup(db, actor))
  if (running) throw createError({ statusCode: 409, message: 'Es läuft schon eine Sicherung. Bitte kurz warten.', data: { message: 'Es läuft schon eine Sicherung. Bitte kurz warten.' } })
  running = true
  const now = new Date()
  const stamp = now.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')
  const sql = new PassThrough()
  const gzip = createGzip({ level: 6 })
  sql.pipe(gzip)
  setResponseHeaders(event, {
    'Content-Type': 'application/gzip',
    'Content-Disposition': `attachment; filename="eudef-portal-${stamp}.sql.gz"`,
    'Cache-Control': 'no-store',
  })
  void writeBackup(String(useRuntimeConfig(event).databaseUrl), sql, actor.callsign, now)
    .then(async (stats) => {
      sql.end()
      await recordBackup(db, actor, stats, now)
    })
    .catch((e) => {
      console.error('[db-backup] abgebrochen:', e)
      // Abbruch mitten im Strom: Datei endet ohne „Ende der Sicherung“, der Browser meldet einen Fehler
      gzip.destroy(e as Error)
    })
    .finally(() => {
      running = false
    })
  return sendStream(event, gzip)
})
