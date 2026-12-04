/**
 * Datenimport aus den Google-Sheets-Exporten.
 *
 *   pnpm data:import --dry-run     Probelauf: liest alles, schreibt nur den Bericht nach import-data/
 *   pnpm data:import               Import in die Datenbank (DATABASE_URL), nur wenn der Probelauf sauber ist
 *
 * Optionen: --dir <Ordner> (Standard: import-data im Repository), --member-list <xlsx>, --demo <html>
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createDb } from '@eudef/db'
import { isBlocking, renderReport } from './report.ts'
import { buildPlan } from './resolve.ts'
import { readDemo } from './sources/demo.ts'
import { readMemberList } from './sources/member-list.ts'
import type { AliasFile } from './staging.ts'
import { writePlan } from './write.ts'
import { readWorkbook } from './xlsx.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

const { values: args } = parseArgs({
  options: {
    'dry-run': { type: 'boolean', default: false },
    'dir': { type: 'string', default: join(repoRoot, 'import-data') },
    'member-list': { type: 'string' },
    'demo': { type: 'string' },
  },
})

const dir = resolve(args.dir!)

/** Neueste Datei im Ordner, die zum Muster passt */
function newest(pattern: RegExp, what: string): string {
  if (!existsSync(dir)) throw new Error(`Ordner ${dir} fehlt.`)
  const files = readdirSync(dir).filter(f => pattern.test(f)).map(f => join(dir, f))
  if (!files.length) throw new Error(`${what} nicht gefunden in ${dir} (erwartet: ${pattern}).`)
  return files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]!
}

async function main() {
  const memberListPath = args['member-list'] ? resolve(args['member-list']) : newest(/^Mitgliederliste.*\.xlsx$/i, 'Export der Mitgliederliste')
  const demoPath = args.demo ? resolve(args.demo) : newest(/\.html?$/i, 'Demo (HTML-Datei)')
  const aliasPath = join(dir, 'aliases.json')
  const aliases: AliasFile = existsSync(aliasPath) ? JSON.parse(readFileSync(aliasPath, 'utf8')) : {}

  console.log(`Lese ${basename(demoPath)} …`)
  const master = readDemo(readFileSync(demoPath, 'utf8'))
  console.log(`Lese ${basename(memberListPath)} …`)
  const list = readMemberList(await readWorkbook(memberListPath))
  const plan = buildPlan(master, list, aliases)

  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  const reportPath = join(dir, `importbericht-${stamp}.md`)
  writeFileSync(reportPath, renderReport(plan, { memberList: basename(memberListPath), demo: basename(demoPath) }))
  const blocking = isBlocking(plan)
  console.log(`${plan.members.length} Mitglieder, ${plan.operations.length} Einsätze, ${plan.trainings.length} Ausbildungen, ${plan.unlocks.length} Slotfreigaben.`)
  console.log(`Unbekannte Namen: ${plan.issues.unknownNames.size}, Rollen: ${plan.issues.unknownRoles.size}, Hinweise: ${plan.issues.warnings.length}`)
  console.log(`Bericht: ${reportPath}`)

  if (args['dry-run']) {
    if (blocking) process.exitCode = 1
    return
  }
  if (blocking) {
    console.error('Abbruch: Der Probelauf ist nicht sauber (siehe Bericht). Es wurde nichts geschrieben.')
    process.exitCode = 1
    return
  }
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL fehlt (siehe .env.example).')
  const { db, pool } = createDb({ url, connectionLimit: 2 })
  try {
    const result = await writePlan(db, plan)
    console.log('Import abgeschlossen:', Object.entries(result).map(([k, v]) => `${k} ${v}`).join(', '))
  }
  finally {
    await pool.end()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
