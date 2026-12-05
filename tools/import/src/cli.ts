/**
 * Datenimport aus den Google-Sheets-Exporten.
 *
 *   pnpm data:import --dry-run     Probelauf: liest alles, schreibt nur den Bericht nach import-data/
 *   pnpm data:import               Import in die Datenbank (DATABASE_URL), nur wenn der Probelauf sauber ist
 *   pnpm data:import --org-only    Nur Organisation und Rechte aus dem Demo-Datenbestand
 *   pnpm data:import --missions    Nur Missions-Stammdaten (Katalog, Rollen, Vorlagen, Begrenzungen) und Modset aus dem Demo-Datenbestand
 *   pnpm data:import --modset      Nur das Modset (05.1) aus dem Demo-Datenbestand
 *   pnpm data:verify               Wirksame Rechte aller Mitglieder in der Datenbank mit der Demo vergleichen
 *
 * Optionale Quellen (neueste passende Datei in import-data/, sonst übersprungen): Personalakten*.xlsx (Dienstakte),
 * Operationen*.xlsx (Wochenblätter: Uhrzeit, Missionsbauer, Besetzung, Rückmeldungen), Missionsanmeldung*.xlsx (nur Abgleich im Bericht).
 *
 * Optionen: --dir <Ordner> (Standard: import-data im Repository), --member-list <xlsx>, --demo <html>,
 * --personnel-files <xlsx>, --operations <xlsx>, --signup <xlsx>, --force-members (Laufbahn/Rang/Eintritt auch bei im Portal
 * fortgeführten Akten überschreiben),
 * --demo-data <json> (Demo-Datenbestand.json aus dem EUDEF-Paket), --force-org (Rechte auch nach Änderungen im Portal überschreiben),
 * --demo-missions (mit --missions: auch die Demo-Missionen anlegen, nur für lokale Tests), --force-missions (Vorlagen/Katalog auch nach Änderungen im Portal überschreiben),
 * --force-rules (bedingte Freigaben aus der Rollen-Matrix auch nach Änderungen im Portal, 06.2, überschreiben),
 * --force-areas (Weitergaben aus der Mitgliederliste auch nach Änderungen im Portal, 06.2 Bereiche, überschreiben),
 * --force-modset (Modset auch dann aus dem Demo-Datenbestand schreiben, wenn es im Portal gespeichert wurde)
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createDb } from '@eudef/db'
import { writeMissionData } from './missions.ts'
import { checkHours, renderHoursCheck } from './hours-check.ts'
import { writeModsetData } from './modset.ts'
import { checkOrgData, verifyPermissions, writeOrg } from './org.ts'
import { isBlocking, renderReport } from './report.ts'
import { buildPlan } from './resolve.ts'
import { readDemo } from './sources/demo.ts'
import { type DemoOrgData, readDemoData } from './sources/demo-data.ts'
import { readMemberList } from './sources/member-list.ts'
import { readPersonnelFiles } from './sources/personnel-files.ts'
import { readSignupWorkbook } from './sources/signup-workbook.ts'
import { readWeeklySheets } from './sources/weekly-sheets.ts'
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
    'demo-data': { type: 'string' },
    'org-only': { type: 'boolean', default: false },
    'force-org': { type: 'boolean', default: false },
    'verify': { type: 'boolean', default: false },
    'missions': { type: 'boolean', default: false },
    'demo-missions': { type: 'boolean', default: false },
    'force-missions': { type: 'boolean', default: false },
    'modset': { type: 'boolean', default: false },
    'force-modset': { type: 'boolean', default: false },
    'force-rules': { type: 'boolean', default: false },
    'force-members': { type: 'boolean', default: false },
    'force-areas': { type: 'boolean', default: false },
    'personnel-files': { type: 'string' },
    'operations': { type: 'string' },
    'signup': { type: 'string' },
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

/** Optionale Quelle: ausdrücklich angegeben oder neueste passende Datei, sonst null */
function optional(arg: string | undefined, pattern: RegExp, what: string): string | null {
  if (arg) return resolve(arg)
  try {
    return newest(pattern, what)
  }
  catch {
    return null
  }
}

/** Demo-Datenbestand (optional): ohne ihn bleiben Organisation und Rechte unverändert */
function loadOrgData(): { org: DemoOrgData, file: string } | null {
  let path = args['demo-data'] ? resolve(args['demo-data']) : null
  if (!path) {
    try {
      path = newest(/^Demo-Datenbestand.*\.json$/i, 'Demo-Datenbestand')
    }
    catch {
      return null
    }
  }
  return { org: readDemoData(readFileSync(path, 'utf8')), file: basename(path) }
}

function openDb() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL fehlt (siehe .env.example).')
  return createDb({ url, connectionLimit: 2 })
}

async function verify(aliases: AliasFile) {
  const data = loadOrgData()
  if (!data) throw new Error(`Demo-Datenbestand*.json fehlt in ${dir}.`)
  const { db, pool } = openDb()
  try {
    const r = await verifyPermissions(db, data.org, aliases.aliases)
    console.log(`Rechte-Abgleich mit ${data.file}: ${r.compared} Mitglieder verglichen.`)
    if (r.unknown.length) console.log(`Ohne Akte in der Datenbank: ${r.unknown.join(', ')}`)
    if (r.notInDemo.length) console.log(`Nicht in der Demo (nicht verglichen): ${r.notInDemo.join(', ')}`)
    if (!r.diffs.length) {
      console.log('Übereinstimmung: Die wirksamen Rechte aller verglichenen Mitglieder entsprechen der Demo.')
      return
    }
    process.exitCode = 1
    console.log(`Abweichungen bei ${r.diffs.length} Mitgliedern:`)
    for (const d of r.diffs) {
      const career = d.careerDb === d.careerDemo ? '' : ` (Laufbahn: Datenbank „${d.careerDb ?? '–'}“, Demo „${d.careerDemo}“)`
      console.log(`- ${d.callsign}${career}`)
      if (d.missing.length) console.log(`    fehlt: ${d.missing.join(', ')}`)
      if (d.extra.length) console.log(`    zusätzlich: ${d.extra.join(', ')}`)
    }
  }
  finally {
    await pool.end()
  }
}

async function importOrg(aliases: AliasFile) {
  const data = loadOrgData()
  if (!data) {
    console.log('Kein Demo-Datenbestand*.json gefunden: Organisation und Rechte bleiben unverändert.')
    return
  }
  console.log(`Lese ${data.file} …`)
  const { db, pool } = openDb()
  try {
    const result = await writeOrg(db, data.org, { aliases: aliases.aliases, force: args['force-org'] })
    console.log('Organisation und Rechte:', Object.entries(result.counts).map(([k, v]) => `${k} ${v}`).join(', '))
    for (const w of result.warnings) console.log(`  Hinweis: ${w}`)
  }
  finally {
    await pool.end()
  }
}

async function importMissions(aliases: AliasFile) {
  const path = args['demo-data']
    ? resolve(args['demo-data'])
    : (() => {
        try {
          return newest(/^Demo-Datenbestand.*\.json$/i, 'Demo-Datenbestand')
        }
        catch {
          return null
        }
      })()
  if (!path) {
    console.log('Kein Demo-Datenbestand*.json gefunden: Missions-Stammdaten bleiben unverändert.')
    return
  }
  console.log(`Lese Missions-Stammdaten aus ${basename(path)} …`)
  const { db, pool } = openDb()
  try {
    const result = await writeMissionData(db, readFileSync(path, 'utf8'), { force: args['force-missions'], demoMissions: args['demo-missions'] })
    console.log('Missionen:', Object.entries(result.counts).map(([k, v]) => `${k} ${v}`).join(', '))
    for (const w of result.warnings) console.log(`  Hinweis: ${w}`)
  }
  finally {
    await pool.end()
  }
  await importModset(aliases, path)
}

/** Modset (05.1) aus dem Demo-Datenbestand; bleibt, wenn es im Portal gespeichert wurde (außer mit --force-modset) */
async function importModset(aliases: AliasFile, demoData?: string) {
  const path = demoData ?? (args['demo-data'] ? resolve(args['demo-data']) : newest(/^Demo-Datenbestand.*\.json$/i, 'Demo-Datenbestand'))
  const { db, pool } = openDb()
  try {
    const ms = await writeModsetData(db, readFileSync(path, 'utf8'), { force: args['force-modset'], aliases: aliases.aliases })
    console.log(ms.note)
  }
  finally {
    await pool.end()
  }
}

async function main() {
  const aliasFile = join(dir, 'aliases.json')
  const aliasData: AliasFile = existsSync(aliasFile) ? JSON.parse(readFileSync(aliasFile, 'utf8')) : {}
  if (args.verify) return verify(aliasData)
  if (args['org-only']) return importOrg(aliasData)
  if (args.missions) return importMissions(aliasData)
  if (args.modset) return importModset(aliasData)

  const memberListPath = args['member-list'] ? resolve(args['member-list']) : newest(/^Mitgliederliste.*\.xlsx$/i, 'Export der Mitgliederliste')
  const demoPath = args.demo ? resolve(args.demo) : newest(/\.html?$/i, 'Demo (HTML-Datei)')

  console.log(`Lese ${basename(demoPath)} …`)
  const master = readDemo(readFileSync(demoPath, 'utf8'))
  console.log(`Lese ${basename(memberListPath)} …`)
  const list = readMemberList(await readWorkbook(memberListPath))
  const filesPath = optional(args['personnel-files'], /^Personalakten.*\.xlsx$/i, 'Personalakten')
  const opsPath = optional(args.operations, /^Operationen.*\.xlsx$/i, 'Operationen')
  const signupPath = optional(args.signup, /^Missionsanmeldung.*\.xlsx$/i, 'Missionsanmeldung')
  const read = async <T>(path: string | null, fn: (wb: Awaited<ReturnType<typeof readWorkbook>>) => T): Promise<T | null> => {
    if (!path) return null
    console.log(`Lese ${basename(path)} …`)
    return fn(await readWorkbook(path))
  }
  const extra = {
    personnelFiles: await read(filesPath, readPersonnelFiles),
    weeklySheets: await read(opsPath, readWeeklySheets),
    signupWorkbook: await read(signupPath, readSignupWorkbook),
  }
  const plan = buildPlan(master, list, aliasData, extra)
  const orgData = loadOrgData()
  const orgNotes = orgData ? checkOrgData(orgData.org, master.careers.map(c => c.name)) : null

  const hours = checkHours(plan, list)
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  const reportPath = join(dir, `importbericht-${stamp}.md`)
  writeFileSync(reportPath, renderReport(plan, {
    memberList: basename(memberListPath),
    demo: basename(demoPath),
    demoData: orgData?.file ?? null,
    personnelFiles: filesPath ? basename(filesPath) : null,
    operations: opsPath ? basename(opsPath) : null,
    signup: signupPath ? basename(signupPath) : null,
  }, orgData && orgNotes ? { org: orgData.org, notes: orgNotes } : null) + '\n\n' + renderHoursCheck(hours) + '\n')
  const blocking = isBlocking(plan)
  console.log(`${plan.members.length} Mitglieder, ${plan.operations.length} Einsätze, ${plan.trainings.length} Ausbildungen, ${plan.unlocks.length} Slotfreigaben.`)
  if (plan.sources.personnelFiles) console.log(`${plan.records.length} Akteneinträge aus ${plan.fileFacts.length} Personalakten.`)
  if (plan.sources.weeklySheets) console.log(`${plan.weeks.length} Wochenblätter zugeordnet, ${plan.weekUnknownNames.size} Namen dort ohne Zuordnung.`)
  const openHours = hours.diffs.filter(d => !d.known).length
  console.log(`Stundenabgleich (AA-31): ${hours.members} Mitglieder, ${openHours} offene und ${hours.diffs.length - openHours} bekannte Abweichungen über 0,1 h.`)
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
  const { db, pool } = openDb()
  try {
    const result = await writePlan(db, plan, { forceRules: args['force-rules'], forceMembers: args['force-members'], forceAreas: args['force-areas'] })
    console.log('Import abgeschlossen:', Object.entries(result).map(([k, v]) => `${k} ${v}`).join(', '))
  }
  finally {
    await pool.end()
  }
  await importOrg(aliasData)
  await importMissions(aliasData)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
