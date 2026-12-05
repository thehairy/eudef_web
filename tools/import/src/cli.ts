/**
 * Datenimport aus den Google-Sheets-Exporten.
 *
 *   pnpm data:import --dry-run     Probelauf: liest alles, schreibt nur den Bericht nach import-data/
 *   pnpm data:import               Import in die Datenbank (DATABASE_URL), nur wenn der Probelauf sauber ist
 *   pnpm data:import --org-only    Nur Organisation und Rechte aus dem Demo-Datenbestand
 *   pnpm data:import --missions    Nur Missions-Stammdaten (Katalog, Rollen, Vorlagen, Begrenzungen) und Modset aus dem Demo-Datenbestand
 *   pnpm data:import --modset      Nur das Modset (05.1) aus dem Demo-Datenbestand
 *   pnpm data:import --planned     Nur die geplanten Missionen aus der Missionsanmeldung (Slotblätter „KW…“ ab heute)
 *   pnpm data:import --sanctions   Nur Sanktionsmatrix, Staffel, Wechselregeln (Demo-Datenbestand) und verhängte Vergehen (Blatt „Matrix“)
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
 * --force-modset (Modset auch dann aus dem Demo-Datenbestand schreiben, wenn es im Portal gespeichert wurde),
 * --force-planned (geplante Missionen auch dann ersetzen, wenn sie im Portal bearbeitet wurden),
 * --force-sanctions (Sanktions-Stammdaten und Wechselregeln auch nach Änderungen im Portal, 06.5/06.6, überschreiben)
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createDb } from '@eudef/db'
import { writeMissionData } from './missions.ts'
import { checkHours, renderHoursCheck } from './hours-check.ts'
import { writeModsetData } from './modset.ts'
import { writeSanctionData } from './sanctions.ts'
import { type MatrixSheet, readMatrixSheet } from './sources/matrix-sheet.ts'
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
import * as out from './term.ts'
import { writePlan } from './write.ts'
import { writePlannedMissions } from './planned-missions.ts'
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
    'planned': { type: 'boolean', default: false },
    'force-planned': { type: 'boolean', default: false },
    'force-rules': { type: 'boolean', default: false },
    'force-members': { type: 'boolean', default: false },
    'force-areas': { type: 'boolean', default: false },
    'sanctions': { type: 'boolean', default: false },
    'force-sanctions': { type: 'boolean', default: false },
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
    out.title('EUDEF-Rechte-Abgleich', data.file)
    out.section('Ergebnis')
    out.ok('Verglichen', `${out.num(r.compared)} Mitglieder`)
    if (r.unknown.length) out.warn('Ohne Akte in DB', r.unknown.join(', '))
    if (r.notInDemo.length) out.warn('Nicht in der Demo', `${r.notInDemo.join(', ')} ${out.dim('(nicht verglichen)')}`)
    if (!r.diffs.length) {
      out.ok('Übereinstimmung', 'Die wirksamen Rechte aller verglichenen Mitglieder entsprechen der Demo.')
      return
    }
    process.exitCode = 1
    out.warn('Abweichungen', `bei ${out.num(r.diffs.length)} Mitgliedern`)
    for (const d of r.diffs) {
      const career = d.careerDb === d.careerDemo ? '' : out.dim(` (Laufbahn: Datenbank „${d.careerDb ?? '–'}“, Demo „${d.careerDemo}“)`)
      console.log(`    ${d.callsign}${career}`)
      if (d.missing.length) out.note(`fehlt: ${d.missing.join(', ')}`)
      if (d.extra.length) out.note(`zusätzlich: ${d.extra.join(', ')}`)
    }
  }
  finally {
    await pool.end()
  }
}

async function importOrg(aliases: AliasFile) {
  const data = loadOrgData()
  if (!data) {
    out.section('Organisation und Rechte')
    out.warn('Übersprungen', 'Kein Demo-Datenbestand*.json gefunden, Organisation und Rechte bleiben unverändert.')
    return
  }
  out.section('Organisation und Rechte')
  out.step(`Lese ${data.file} …`)
  const { db, pool } = openDb()
  try {
    const result = await writeOrg(db, data.org, { aliases: aliases.aliases, force: args['force-org'] })
    out.grid(Object.entries(result.counts))
    for (const w of result.warnings) out.warn('Hinweis', w)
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
    out.section('Missions-Stammdaten')
    out.warn('Übersprungen', 'Kein Demo-Datenbestand*.json gefunden, Missions-Stammdaten bleiben unverändert.')
    return
  }
  out.section('Missions-Stammdaten')
  out.step(`Lese ${basename(path)} …`)
  const { db, pool } = openDb()
  try {
    const result = await writeMissionData(db, readFileSync(path, 'utf8'), { force: args['force-missions'], demoMissions: args['demo-missions'] })
    out.grid(Object.entries(result.counts))
    for (const w of result.warnings) out.warn('Hinweis', w)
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
    if (ms.written) out.ok('Modset', ms.note.replace(/^Modset /, ''))
    else out.warn('Modset', ms.note)
  }
  finally {
    await pool.end()
  }
}

/** Geplante Missionen aus der Missionsanmeldung (nach den Missions-Stammdaten: braucht Rollen und Standard-Vorlage) */
async function importPlanned(planned: ReturnType<typeof buildPlan>['planned']) {
  out.section('Geplante Missionen')
  if (!planned.missions.length) {
    out.warn('Übersprungen', 'Keine Slotblätter „KW…“ mit Datum ab heute in der Missionsanmeldung.')
    return
  }
  const { db, pool } = openDb()
  try {
    const result = await writePlannedMissions(db, planned, { force: args['force-planned'] })
    out.grid(Object.entries(result.counts))
    for (const m of planned.missions) {
      const line = `${m.title} ${out.dim(`(${m.sheet})`)}`
      if (result.kept.includes(m.key)) out.warn(m.date, `${line} – behalten`)
      else out.ok(m.date, line)
    }
    for (const w of result.warnings) out.warn('Hinweis', w)
  }
  finally {
    await pool.end()
  }
}

/** Sanktionsmatrix, Staffel, Wechselregeln und verhängte Vergehen (Blatt „Matrix“) */
async function importSanctions(aliases: AliasFile, matrix: MatrixSheet | null) {
  out.section('Sanktionen')
  let path: string | null = args['demo-data'] ? resolve(args['demo-data']) : null
  if (!path) {
    try {
      path = newest(/^Demo-Datenbestand.*\.json$/i, 'Demo-Datenbestand')
    }
    catch {
      out.warn('Übersprungen', 'Kein Demo-Datenbestand*.json gefunden, Sanktionen bleiben unverändert.')
      return
    }
  }
  if (!matrix) out.warn('Blatt „Matrix“', 'fehlt in der Mitgliederliste, verhängte Vergehen bleiben unverändert.')
  const { db, pool } = openDb()
  try {
    const r = await writeSanctionData(db, readFileSync(path, 'utf8'), matrix, { force: args['force-sanctions'], aliases: aliases.aliases })
    out.grid(Object.entries(r.counts))
    if (r.unknownNames.length) out.warn('Ohne Akte', `${out.num(r.unknownNames.length)} Namen aus dem Blatt „Matrix“ ${out.dim('(nicht übernommen, siehe Bericht)')}`)
    for (const w of r.warnings) out.warn('Hinweis', w)
  }
  finally {
    await pool.end()
  }
}

/** Abschnitt für den Importbericht: verhängte Vergehen aus dem Blatt „Matrix“ */
function renderMatrix(matrix: MatrixSheet | null, known: Set<string>, aliases: AliasFile): string {
  if (!matrix) return '## Sanktionsmatrix\n\nBlatt „Matrix“ fehlt.'
  const name = (n: string) => (aliases.aliases?.[n] ?? n).toLowerCase()
  const unknown = [...new Set(matrix.entries.filter(e => !known.has(name(e.name))).map(e => e.name))]
  const lines = ['## Sanktionsmatrix', '', `${matrix.entries.length} verhängte Vergehen in ${matrix.offenses.length} Vergehensarten.`]
  if (unknown.length) lines.push('', `Ohne Akte (nicht übernommen): ${unknown.join(', ')}`)
  if (matrix.skipped.length) lines.push('', 'Nicht lesbare Zellen:', ...matrix.skipped.map(x => `- ${x}`))
  return lines.join('\n')
}

async function main() {
  const aliasFile = join(dir, 'aliases.json')
  const aliasData: AliasFile = existsSync(aliasFile) ? JSON.parse(readFileSync(aliasFile, 'utf8')) : {}
  if (args.verify) return verify(aliasData)
  if (args['org-only']) {
    out.title('EUDEF-Datenimport', 'nur Organisation und Rechte')
    return importOrg(aliasData)
  }
  if (args.missions) {
    out.title('EUDEF-Datenimport', 'nur Missions-Stammdaten')
    return importMissions(aliasData)
  }
  if (args.modset) {
    out.title('EUDEF-Datenimport', 'nur Modset')
    out.section('Modset')
    return importModset(aliasData)
  }

  const memberListPath = args['member-list'] ? resolve(args['member-list']) : newest(/^Mitgliederliste.*\.xlsx$/i, 'Export der Mitgliederliste')
  const demoPath = args.demo ? resolve(args.demo) : newest(/\.html?$/i, 'Demo (HTML-Datei)')

  out.title('EUDEF-Datenimport', args['dry-run'] ? 'Probelauf, schreibt nichts' : 'Import in die Datenbank')
  out.section('Quellen')
  out.step(`Lese ${basename(demoPath)} …`)
  const master = readDemo(readFileSync(demoPath, 'utf8'))
  out.step(`Lese ${basename(memberListPath)} …`)
  const memberBook = await readWorkbook(memberListPath)
  const list = readMemberList(memberBook)
  const matrix = readMatrixSheet(memberBook)
  const filesPath = optional(args['personnel-files'], /^Personalakten.*\.xlsx$/i, 'Personalakten')
  const opsPath = optional(args.operations, /^Operationen.*\.xlsx$/i, 'Operationen')
  const signupPath = optional(args.signup, /^Missionsanmeldung.*\.xlsx$/i, 'Missionsanmeldung')
  const read = async <T>(path: string | null, fn: (wb: Awaited<ReturnType<typeof readWorkbook>>) => T): Promise<T | null> => {
    if (!path) return null
    out.step(`Lese ${basename(path)} …`)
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
  }, orgData && orgNotes ? { org: orgData.org, notes: orgNotes } : null) + '\n\n' + renderHoursCheck(hours)
  + '\n\n' + renderMatrix(matrix, new Set(plan.members.map(m => m.callsign.toLowerCase())), aliasData) + '\n')
  const blocking = isBlocking(plan)
  const skipped = [['Personalakten', filesPath], ['Operationen', opsPath], ['Missionsanmeldung', signupPath]].filter(([, p]) => !p).map(([n]) => n)
  if (skipped.length) out.warn('Nicht gefunden', `${skipped.join(', ')} ${out.dim('(übersprungen)')}`)

  out.section('Importplan')
  const planned: [string, number][] = [
    ['Mitglieder', plan.members.length],
    ['Einsätze', plan.operations.length],
    ['Teilnahmen', plan.operations.reduce((n, o) => n + o.participations.length, 0)],
    ['Ausbildungen', plan.trainings.length],
    ['Slotfreigaben', plan.unlocks.length],
  ]
  if (plan.sources.personnelFiles) planned.push(['Personalakten', plan.fileFacts.length], ['Akteneinträge', plan.records.length])
  if (plan.sources.weeklySheets) planned.push(['Wochenblätter', plan.weeks.length])
  if (plan.sources.signupWorkbook) planned.push(['Geplante Missionen', plan.planned.missions.length])
  out.grid(planned)

  out.section('Prüfung')
  const openHours = hours.diffs.filter(d => !d.known).length
  const hoursText = `${out.num(hours.members)} Mitglieder, ${out.num(openHours)} offene, ${out.num(hours.diffs.length - openHours)} bekannte Abweichungen ${out.dim('(über 0,1 h)')}`
  if (openHours) out.warn('Stundenabgleich', hoursText)
  else out.ok('Stundenabgleich', hoursText)
  const unknown = plan.issues.unknownNames.size + plan.issues.unknownRoles.size
  const unknownText = `${out.num(plan.issues.unknownNames.size)} Namen, ${out.num(plan.issues.unknownRoles.size)} Rollen`
  if (unknown) out.warn('Unbekannt', unknownText)
  else out.ok('Unbekannt', unknownText)
  if (plan.sources.weeklySheets && plan.weekUnknownNames.size) out.warn('Wochenblätter', `${out.num(plan.weekUnknownNames.size)} Namen ohne Zuordnung ${out.dim('(stehen als „Ehemaliges Mitglied“)')}`)
  if (plan.planned.guests.size) out.warn('Geplante Missionen', `${out.num(plan.planned.guests.size)} Spieler ohne Akte bleiben unbelegt ${out.dim('(siehe Bericht)')}`)
  if (plan.issues.warnings.length) out.warn('Hinweise', `${out.num(plan.issues.warnings.length)} ${out.dim('(siehe Bericht)')}`)
  else out.ok('Hinweise', 'keine')
  console.log(`    ${out.dim('Bericht')} ${out.path(reportPath)}`)

  if (args['dry-run']) {
    console.log()
    if (blocking) {
      out.fail('Nicht sauber', 'Ein Import würde abbrechen (siehe Bericht).')
      process.exitCode = 1
    }
    else out.ok('Probelauf sauber', out.dim('Nichts geschrieben. Import mit: pnpm data:import'))
    return
  }
  if (blocking) {
    console.log()
    out.fail('Abbruch', 'Der Probelauf ist nicht sauber (siehe Bericht). Es wurde nichts geschrieben.')
    process.exitCode = 1
    return
  }
  if (args.planned) {
    await importPlanned(plan.planned)
    return
  }
  if (args.sanctions) {
    await importSanctions(aliasData, matrix)
    return
  }
  const { db, pool } = openDb()
  try {
    const result = await writePlan(db, plan, { forceRules: args['force-rules'], forceMembers: args['force-members'], forceAreas: args['force-areas'] })
    out.section('Datenbank')
    out.grid(Object.entries(result))
  }
  finally {
    await pool.end()
  }
  await importOrg(aliasData)
  await importMissions(aliasData)
  await importSanctions(aliasData, matrix)
  if (plan.sources.signupWorkbook) await importPlanned(plan.planned)
  console.log()
  out.ok('Import abgeschlossen')
}

main().catch((error) => {
  console.log()
  out.fail('Fehler', error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
