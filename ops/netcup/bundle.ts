/**
 * Baut das Upload-Paket für das netcup Webhosting (Plesk/Passenger): pnpm netcup:bundle [--skip-build]
 *
 * Ergebnis in dist/netcup/app (Inhalt = Anwendungsstamm in Plesk):
 *   app.cjs              Startdatei für Passenger: liest ../.env, spielt Migrationen ein, startet Nitro
 *   server/, public/     Nuxt-Build (.output), läuft ohne node_modules aus dem Repo
 *   db/src/migrate.mjs   Migrationen als eine Datei (drizzle-orm und mysql2 eingebaut), db/migrations/*.sql
 *   ops/backup.sh        Datenbank-Backup für einen Cronjob
 *   tmp/                 `touch tmp/restart.txt` startet die Anwendung neu
 *   VERSION              „<Commit> <Zeit>“ des Pakets (Entwicklerportal › 02 Deploy)
 * Der Workflow „Deploy netcup Webhosting“ legt genau diesen Inhalt in den Branch deploy-netcup, den Plesk-Git abholt.
 * Anleitung: docs/betrieb-netcup.md
 */
import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const out = join(root, 'dist', 'netcup', 'app')
const run = (cmd: string, args: string[]) => execFileSync(cmd, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' })

if (!process.argv.includes('--skip-build')) run('pnpm', ['--filter', '@eudef/web', 'build'])

rmSync(join(root, 'dist', 'netcup'), { recursive: true, force: true })
mkdirSync(out, { recursive: true })
cpSync(join(root, 'apps', 'web', '.output'), out, { recursive: true, verbatimSymlinks: false, dereference: true })

await build({
  entryPoints: [join(root, 'packages', 'db', 'src', 'migrate.ts')],
  outfile: join(out, 'db', 'src', 'migrate.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  logLevel: 'warning',
  // mysql2 ist CommonJS und braucht require() für Node-Module
  banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
})
cpSync(join(root, 'packages', 'db', 'migrations'), join(out, 'db', 'migrations'), { recursive: true })

mkdirSync(join(out, 'ops'), { recursive: true })
cpSync(join(root, 'ops', 'netcup', 'backup.sh'), join(out, 'ops', 'backup.sh'))
chmodSync(join(out, 'ops', 'backup.sh'), 0o755)
cpSync(join(root, 'ops', 'netcup', 'app.cjs'), join(out, 'app.cjs'))
mkdirSync(join(out, 'tmp'), { recursive: true })
// Leere Ordner kommen nicht in Git (Branch deploy-netcup für Plesk-Git)
writeFileSync(join(out, 'tmp', '.gitkeep'), '')

// Stand des Pakets: volle SHA + Zeit. app.cjs reicht das als EUDEF_BUILD an den Server weiter (Entwicklerportal › 02 Deploy
// vergleicht damit den ausgerollten Zweig und erkennt, ob Plesk den neuen Stand geholt hat).
let commit = 'unbekannt'
try {
  commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
}
catch { /* kein Git */ }
writeFileSync(join(out, 'VERSION'), `${commit} ${new Date().toISOString()}\n`)
console.log(`Paket fertig: ${out} (${commit.slice(0, 7)})`)
