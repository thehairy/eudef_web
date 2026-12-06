/**
 * Phase 7: Sanktions-Stammdaten aus dem Demo-Datenbestand (Ebenen `mxLevels`, Strafen `mxPen`, Vergehen `mxOff`,
 * Einstellungen `sancRules`/`mxCfg`/`absAlert`, Wechselregeln `lbRules`) und verhängte Vergehen aus dem Blatt „Matrix“.
 *
 * Stammdaten bleiben, sobald sie im Portal geändert wurden (audit_log `sanctions.*` bzw. `org.career.rule`), außer mit
 * --force-sanctions. Vergehen aus dem Blatt werden über import_ref („Matrix!C9#1“) ersetzt; im Portal zurückgenommene
 * behalten ihre Rücknahme. Bereits abgebaute Punkte werden beim Import als abgebaut markiert, ohne Akteneintrag.
 */
import { and, eq, inArray, isNotNull, isNull, like, or, sql } from 'drizzle-orm'
import { type Database, schema as s } from '@eudef/db'
import { berlinDateTimeToUtc, matrixConfigOf, offenseDecay } from '@eudef/domain'
import type { MatrixSheet } from './sources/matrix-sheet.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]
type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
const numOrNull = (v: unknown) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v))

export const MATRIX_IMPORT_BY = 'Import Matrix'
export const MATRIX_IMPORT_REASON = 'Übernommen aus der Mitgliederliste (Matrix)'
const ALERT_TYPES: Record<string, string> = { HAUPTEVENT: 'main_event', OFFDUTY: 'off_duty', MANOEVER: 'drill', MANÖVER: 'drill', AUSBILDUNG: 'training' }

export interface DemoSanctionData {
  levels: { key: string, name: string, level: number }[]
  penalties: { code: string, name: string, effect: string }[]
  offenses: {
    key: string
    name: string
    autoSource: 'training_absence' | 'drill_absence' | null
    stages: { who: string, min: string, max: string, mid: string, allow: string[], auto: ({ code: string } & Record<string, unknown>)[] }[]
  }[]
  settings: { sancRules: unknown, mxCfg: unknown, absAlert: unknown }
  careerRules: { career: string, minRank: string | null, operationHours: number | null, operationArea: number | null, trainingHours: number | null, trainingArea: number | null, serviceDays: number | null }[]
}

export function readDemoSanctions(json: string): DemoSanctionData | null {
  const d = obj(JSON.parse(json))
  if (!Array.isArray(d.mxOff) || !Array.isArray(d.mxPen)) return null
  const sr = obj(d.sancRules)
  const cfg = obj(d.mxCfg)
  const al = obj(d.absAlert)
  return {
    levels: arr(d.mxLevels).map(obj).map(l => ({ key: str(l.key), name: str(l.name), level: Number(l.lv) || 0 })),
    penalties: arr(d.mxPen).map(obj).map(p => ({ code: str(p.code), name: str(p.name), effect: str(p.fx) || 'none' })),
    offenses: arr(d.mxOff).map(obj).map(o => ({
      key: str(o.id),
      name: str(o.name),
      autoSource: o.auto === 'train' ? 'training_absence' as const : o.auto === 'man' ? 'drill_absence' as const : null,
      stages: arr(o.st).map(obj).map(st => ({
        who: str(st.who),
        min: str(st.min),
        max: str(st.max),
        mid: str(st.mid),
        allow: arr(st.allow).map(str).filter(Boolean),
        auto: arr(st.auto).map(obj).map(a => ({ ...a, code: str(a.code) })).filter(a => a.code),
      })),
    })),
    settings: {
      sancRules: d.sancRules
        ? { stages: arr(sr.stages).map(obj).map(x => ({ n: Number(x.n), hours: Number(x.h ?? x.hours), days: Number(x.days) })), roleStages: Array.isArray(sr.roleStages) ? sr.roleStages : sr.role ? [{ ...obj(sr.role), n: 2 }] : undefined }
        : null,
      mxCfg: d.mxCfg
        ? { points: arr(cfg.pts ?? cfg.points).map(Number), limit: cfg.limit, decayDays: cfg.decayDays, stageDays: cfg.stageDays, escalation: cfg.esc ?? cfg.escalation }
        : null,
      absAlert: d.absAlert
        ? { streak: al.streak, count: al.count, months: al.months, types: arr(al.types).map(t => ALERT_TYPES[str(t).toUpperCase()]).filter(Boolean) }
        : null,
    },
    careerRules: Object.entries(obj(d.lbRules)).map(([career, v]) => {
      const r = obj(v)
      return {
        career,
        minRank: str(r.minRank) || null,
        operationHours: numOrNull(r.einH),
        operationArea: numOrNull(r.einA),
        trainingHours: numOrNull(r.ausH),
        trainingArea: numOrNull(r.ausA),
        serviceDays: numOrNull(r.days),
      }
    }),
  }
}

export interface SanctionImportResult {
  counts: Record<string, number>
  warnings: string[]
  /** Namen aus dem Blatt ohne Akte (ehemalige Mitglieder), nur für den Bericht */
  unknownNames: string[]
  masterWritten: boolean
}

/** Wurden Sanktions-Stammdaten oder Wechselregeln im Portal geändert? */
async function portalEdits(db: Tx) {
  const rows = await db.select({ n: sql<number>`count(*)` }).from(s.auditLog)
    .where(and(isNotNull(s.auditLog.actorId), or(like(s.auditLog.action, 'sanctions.%'), eq(s.auditLog.action, 'org.career.rule'))))
  return Number(rows[0]?.n ?? 0) > 0
}

async function writeMaster(tx: Tx, data: DemoSanctionData, warnings: string[]) {
  for (const l of data.levels) {
    await tx.insert(s.sanctionLevel).values(l).onDuplicateKeyUpdate({ set: { name: l.name, level: l.level } })
  }
  for (const [i, p] of data.penalties.entries()) {
    await tx.insert(s.penalty).values({ ...p, sort: i }).onDuplicateKeyUpdate({ set: { name: p.name, effect: p.effect, sort: i } })
  }
  for (const [i, o] of data.offenses.entries()) {
    await tx.insert(s.offense).values({ key: o.key, name: o.name, autoSource: o.autoSource, sort: i }).onDuplicateKeyUpdate({ set: { name: o.name, autoSource: o.autoSource, sort: i } })
  }
  const [levels, penalties, offenses] = await Promise.all([
    tx.select().from(s.sanctionLevel),
    tx.select().from(s.penalty),
    tx.select().from(s.offense).where(inArray(s.offense.key, data.offenses.map(o => o.key))),
  ])
  const levelId = new Map(levels.map(l => [l.key, l.id]))
  const penaltyId = new Map(penalties.map(p => [p.code, p.id]))
  const fallbackLevel = levels.sort((a, b) => b.level - a.level)[0]?.id
  if (offenses.length) {
    const ids = offenses.map(o => o.id)
    await tx.delete(s.offenseStagePenalty).where(inArray(s.offenseStagePenalty.offenseId, ids))
    await tx.delete(s.offenseStage).where(inArray(s.offenseStage.offenseId, ids))
  }
  let stages = 0
  for (const o of data.offenses) {
    const offenseId = offenses.find(x => x.key === o.key)!.id
    for (const [i, st] of o.stages.slice(0, 3).entries()) {
      const lv = levelId.get(st.who) ?? fallbackLevel
      if (lv == null) throw new Error('Demo-Datenbestand: keine Ebenen der Sanktionsmatrix (mxLevels).')
      if (!levelId.has(st.who)) warnings.push(`Vergehen „${o.name}“ Stufe ${i + 1}: Ebene „${st.who}“ unbekannt, höchste Ebene gesetzt.`)
      await tx.insert(s.offenseStage).values({ offenseId, stage: i + 1, levelId: lv, minText: st.min.slice(0, 255), maxText: st.max.slice(0, 255), midText: st.mid.slice(0, 255) })
      stages++
      const codes = [...new Set([...st.allow, ...st.auto.map(a => a.code)])]
      for (const code of codes) {
        const pid = penaltyId.get(code)
        if (!pid) {
          warnings.push(`Vergehen „${o.name}“ Stufe ${i + 1}: Strafe ${code} unbekannt.`)
          continue
        }
        const auto = st.auto.find(a => a.code === code)
        const params = auto ? Object.fromEntries(Object.entries(auto).filter(([k, v]) => ['frac', 'weeks', 'days'].includes(k) && Number.isFinite(Number(v))).map(([k, v]) => [k, Number(v)])) : null
        await tx.insert(s.offenseStagePenalty).values({ offenseId, stage: i + 1, penaltyId: pid, automatic: !!auto, params: params && Object.keys(params).length ? params : null })
      }
    }
  }
  for (const [key, value] of Object.entries(data.settings)) {
    if (value == null) continue
    await tx.insert(s.setting).values({ key, value }).onDuplicateKeyUpdate({ set: { value, updatedById: null } })
  }
  // Wechselregeln (06.6)
  const [careers, ranks, areas] = await Promise.all([
    tx.select().from(s.career),
    tx.select({ id: s.rank.id, name: s.rank.name, sort: s.rank.sort }).from(s.rank),
    tx.select({ id: s.area.id }).from(s.area).orderBy(s.area.sort, s.area.id),
  ])
  let rules = 0
  for (const r of data.careerRules) {
    const career = careers.find(c => c.name === r.career)
    if (!career) {
      warnings.push(`Wechselregel: Laufbahn „${r.career}“ fehlt.`)
      continue
    }
    const rank = r.minRank ? ranks.filter(x => x.name === r.minRank).sort((a, b) => a.sort - b.sort)[0] : undefined
    if (r.minRank && !rank) warnings.push(`Wechselregel ${r.career}: Rang „${r.minRank}“ fehlt.`)
    const area = (i: number | null) => (i == null ? null : areas[i]?.id ?? null)
    const v = {
      minRankId: rank?.id ?? null,
      operationHours: r.operationHours,
      operationAreaId: r.operationHours ? area(r.operationArea) : null,
      trainingHours: r.trainingHours,
      trainingAreaId: r.trainingHours ? area(r.trainingArea) : null,
      serviceDays: r.serviceDays,
    }
    await tx.insert(s.careerRule).values({ careerId: career.id, ...v }).onDuplicateKeyUpdate({ set: v })
    rules++
  }
  return { Ebenen: data.levels.length, Strafen: data.penalties.length, Vergehen: data.offenses.length, Stufen: stages, Wechselregeln: rules }
}

async function writeMatrixRecords(tx: Tx, data: DemoSanctionData, sheet: MatrixSheet, aliases: Record<string, string>, warnings: string[]) {
  const unknown = new Set<string>()
  if (sheet.offenses.length !== data.offenses.length) {
    warnings.push(`Blatt „Matrix“ hat ${sheet.offenses.length} Vergehen, der Demo-Datenbestand ${data.offenses.length}: verhängte Vergehen nicht übernommen.`)
    return { counts: {} as Record<string, number>, unknown: [] as string[] }
  }
  for (const s2 of sheet.skipped) warnings.push(`Matrix: Zelle nicht lesbar (${s2.split(':')[0]}).`)
  const [members, offenses] = await Promise.all([
    tx.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member),
    tx.select({ id: s.offense.id, key: s.offense.key }).from(s.offense),
  ])
  const byName = new Map(members.map(m => [m.callsign.toLowerCase(), m.id]))
  const find = (name: string) => byName.get((aliases[name] ?? name).toLowerCase())
  const keep: string[] = []
  let written = 0
  for (const e of sheet.entries) {
    const memberId = find(e.name)
    if (!memberId) {
      unknown.add(e.name)
      continue
    }
    const offenseId = offenses.find(o => o.key === data.offenses[e.offenseIndex]!.key)?.id
    if (!offenseId) continue
    const reason = e.note ? `${MATRIX_IMPORT_REASON}: ${noteText(e.note, data)}` : MATRIX_IMPORT_REASON
    const v = { memberId, offenseId, stage: e.stage, at: berlinDateTimeToUtc(e.date, '20:00'), byName: MATRIX_IMPORT_BY, reason: reason.slice(0, 1024), imported: true }
    await tx.insert(s.offenseRecord).values({ ...v, importRef: e.ref }).onDuplicateKeyUpdate({ set: v })
    keep.push(e.ref)
    written++
  }
  const stale = await tx.select({ id: s.offenseRecord.id, ref: s.offenseRecord.importRef }).from(s.offenseRecord)
    .where(and(eq(s.offenseRecord.imported, true), like(s.offenseRecord.importRef, 'Matrix!%')))
  const gone = stale.filter(r => !keep.includes(r.ref ?? ''))
  if (gone.length) await tx.delete(s.offenseRecord).where(inArray(s.offenseRecord.id, gone.map(r => r.id)))

  // Punkte, die laut Abbau-Regel schon weg sind, gelten als abgebaut (ohne Akteneintrag: die Historie kommt aus der Akte)
  const [cfgRow] = await tx.select().from(s.setting).where(eq(s.setting.key, 'mxCfg'))
  const cfg = matrixConfigOf(cfgRow?.value)
  const memberIds = [...new Set(sheet.entries.map(e => find(e.name)).filter((id): id is number => id != null))]
  let decayed = 0
  if (memberIds.length) {
    const recs = await tx.select().from(s.offenseRecord).where(inArray(s.offenseRecord.memberId, memberIds))
    const now = Date.now()
    for (const id of memberIds) {
      const mine = recs.filter(r => r.memberId === id)
      const d = offenseDecay(mine.map(r => ({ id: r.id, offenseId: r.offenseId, stage: r.stage, at: r.at.getTime(), revoked: !!r.revokedAt })), cfg, now)
      for (const r of mine) {
        const at = d.goneAt.get(r.id)
        if (!r.imported || r.decayedAt || at == null) continue
        await tx.update(s.offenseRecord).set({ decayedAt: new Date(at) }).where(and(eq(s.offenseRecord.id, r.id), isNull(s.offenseRecord.decayedAt)))
        decayed++
      }
    }
  }
  return { counts: { 'Vergehen (Matrix)': written, 'davon abgebaut': decayed, 'entfernt': gone.length }, unknown: [...unknown] }
}

/** Bemerkung aus dem Blatt: Strafcode in Klammern („E9“) wird mit Namen geschrieben */
function noteText(note: string, data: DemoSanctionData) {
  return note.split(' · ').map((part) => {
    const p = data.penalties.find(x => x.code === part.trim().toUpperCase())
    return p ? `${p.code} – ${p.name}` : part
  }).join(' · ')
}

export async function writeSanctionData(db: Database, json: string, sheet: MatrixSheet | null, opts: { force?: boolean, aliases?: Record<string, string> } = {}): Promise<SanctionImportResult> {
  const data = readDemoSanctions(json)
  if (!data) return { counts: {}, warnings: ['Keine Sanktionsmatrix im Demo-Datenbestand.'], unknownNames: [], masterWritten: false }
  const warnings: string[] = []
  return db.transaction(async (tx) => {
    let counts: Record<string, number> = {}
    let masterWritten = false
    const existing = await tx.select({ n: sql<number>`count(*)` }).from(s.offense)
    if (await portalEdits(tx) && !opts.force && Number(existing[0]?.n ?? 0) > 0) {
      warnings.push('Sanktions-Stammdaten und Wechselregeln wurden im Portal geändert und bleiben (mit --force-sanctions überschreiben).')
    }
    else {
      counts = await writeMaster(tx, data, warnings)
      masterWritten = true
    }
    let unknownNames: string[] = []
    if (sheet) {
      const r = await writeMatrixRecords(tx, data, sheet, opts.aliases ?? {}, warnings)
      counts = { ...counts, ...r.counts }
      unknownNames = r.unknown
    }
    return { counts, warnings, unknownNames, masterWritten }
  })
}
