/*
 * Startdatei für das netcup Webhosting (Plesk › Node.js › „Anwendungsstartdatei“: app.cjs).
 * 1. Liest die .env eine Ebene über dem Anwendungsstamm (bleibt beim Hochladen eines neuen Pakets erhalten).
 *    Werte aus den Plesk-Umgebungsvariablen haben Vorrang.
 * 2. Spielt die Migrationen ein (mit Datenbank-Sperre, mehrere Prozesse dürfen gleichzeitig starten).
 *    Schlägt das fehl, startet die Website nicht: lieber Fehlerseite als falsches Schema.
 * 3. Startet den Nitro-Server. Passenger übernimmt den Port.
 * CommonJS, weil Passenger die Startdatei mit require() lädt; der Server selbst ist ein ES-Modul.
 */
const { spawnSync } = require('node:child_process')
const { existsSync } = require('node:fs')
const { join } = require('node:path')

const envFile = join(__dirname, '..', '.env')
if (existsSync(envFile)) process.loadEnvFile(envFile)
process.env.NODE_ENV ||= 'production'

const migrate = spawnSync(process.execPath, [join(__dirname, 'db', 'src', 'migrate.mjs')], { stdio: 'inherit', env: process.env })
if (migrate.status !== 0) {
  console.error('[start] Migration fehlgeschlagen, die Website startet nicht.')
  process.exit(1)
}

import('./server/index.mjs').catch((error) => {
  console.error('[start] Server konnte nicht starten:', error)
  process.exit(1)
})
