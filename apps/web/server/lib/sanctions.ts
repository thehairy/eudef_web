/**
 * Sanktionen (Phase 7): Staffel bei unentschuldigtem Fehlen (SA-01 bis SA-08), Sanktionen mit Wirkung (DO-27),
 * Sanktionsmatrix (SA-09 bis SA-24), Hinweis wiederholtes Fehlen (AA-21, AA-22) und Punkteabbau (Job).
 * Server-Funktionen mit Datenbank als Parameter, damit Vitest sie gegen MySQL prüfen kann.
 */
import { and, asc, desc, eq, inArray, isNull, schema as s, sql } from '@eudef/db'
import {
  absenceAlert, absenceAlertOf, type AlertEvent, type AutoPenalty, autoPenaltyParams, berlinDate, berlinDateTimeToUtc, type DownMode, formatGermanDate,
  isPenaltyEffect, type ManualSanctionInput, matrixConfigOf, nextStageText, offenseDecay, offenseMessage, type OffenseRecordInput, offenseStage, ownDossierLocked,
  type PenaltyEffect, type PenaltyParams, penaltyText, type PermissionKey, sanctionAt, sanctionedUnlock, sanctionLevelOf, sanctionRulesOf, firstRoleStageN, nextRoleStageText, type SanctionState,
  sanctionWindows, stagePoints, type UnexcusedAbsence, type UnlockCode,
} from '@eudef/domain'
import { bookSanctionCredits, revokeSanctionCredits, sanctionCreditsError } from './credits-sources.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { loadMaster, loadMissionState, type MissionMaster } from './mission-data.ts'
import { type Db, loadRanks, type RankInfo, today } from './people.ts'
import { queueSanctionMessage } from './personnel-messages.ts'
import { promote } from './promotions.ts'
import { dischargeMember, logRecord, reinstateMember } from './records.ts'

export interface SanctionViewer extends Actor {
  permissions: readonly PermissionKey[] | readonly string[]
}

const perms = (v: SanctionViewer) => v.permissions as readonly PermissionKey[]
const SYSTEM = 'System (Matrix)'
const DAY = 864e5

/* ------------------------------------------------------------------ Einstellungen (06.5) */

export const SETTING_RULES = 'sancRules'
export const SETTING_MATRIX = 'mxCfg'
export const SETTING_ALERT = 'absAlert'

export async function sanctionSettings(db: Db) {
  const rows = await db.select().from(s.setting).where(inArray(s.setting.key, [SETTING_RULES, SETTING_MATRIX, SETTING_ALERT]))
  const v = (k: string) => rows.find(r => r.key === k)?.value
  return { rules: sanctionRulesOf(v(SETTING_RULES)), matrix: matrixConfigOf(v(SETTING_MATRIX)), alert: absenceAlertOf(v(SETTING_ALERT)) }
}

export async function saveSetting(db: Db, actorId: number | null, key: string, value: unknown) {
  await db.insert(s.setting).values({ key, value, updatedById: actorId }).onDuplicateKeyUpdate({ set: { value, updatedById: actorId } })
}

/* ------------------------------------------------------------------ Matrix-Stammdaten */

export async function loadMatrix(db: Db) {
  const [levels, penalties, offenses, stages, stagePens] = await Promise.all([
    db.select().from(s.sanctionLevel).orderBy(desc(s.sanctionLevel.level)),
    db.select().from(s.penalty).orderBy(asc(s.penalty.sort), asc(s.penalty.id)),
    db.select().from(s.offense).orderBy(asc(s.offense.sort), asc(s.offense.id)),
    db.select().from(s.offenseStage),
    db.select().from(s.offenseStagePenalty),
  ])
  const penaltyById = new Map(penalties.map(p => [p.id, p]))
  const levelById = new Map(levels.map(l => [l.id, l]))
  return {
    levels: levels.map(l => ({ id: l.id, key: l.key, name: l.name, level: l.level })),
    penalties: penalties.map(p => ({ id: p.id, code: p.code, name: p.name, effect: (isPenaltyEffect(p.effect) ? p.effect : 'none') as PenaltyEffect })),
    offenses: offenses.map(o => ({
      id: o.id,
      key: o.key,
      name: o.name,
      autoSource: o.autoSource,
      stages: [1, 2, 3].map((n) => {
        const st = stages.find(x => x.offenseId === o.id && x.stage === n)
        const lv = st ? levelById.get(st.levelId) : undefined
        const pens = stagePens.filter(x => x.offenseId === o.id && x.stage === n)
        return {
          stage: n,
          exists: !!st,
          levelId: st?.levelId ?? null,
          levelKey: lv?.key ?? 'kpf',
          levelName: lv?.name ?? 'Kompanieführung',
          level: lv?.level ?? 4,
          minText: st?.minText ?? '',
          maxText: st?.maxText ?? '',
          midText: st?.midText ?? '',
          allowed: pens.map(x => penaltyById.get(x.penaltyId)?.code).filter((c): c is string => !!c),
          auto: pens.filter(x => x.automatic).map(x => ({ code: penaltyById.get(x.penaltyId)?.code ?? '', ...(x.params ?? {}) }) as AutoPenalty).filter(x => x.code),
        }
      }),
    })),
  }
}

export type Matrix = Awaited<ReturnType<typeof loadMatrix>>

/* ------------------------------------------------------------------ Staffel und Wirkungen */

/** Missionsbeginne für „n Events“ (veröffentlichte Missionen und vergangene Einsätze) */
export async function missionStarts(db: Db): Promise<number[]> {
  const [ms, ops] = await Promise.all([
    db.select({ at: s.mission.startsAt }).from(s.mission).where(inArray(s.mission.status, ['published', 'ended'])),
    db.select({ at: s.operation.startsAt, date: s.operation.date }).from(s.operation).where(isNull(s.operation.missionId)),
  ])
  return [...new Set([...ms.map(m => m.at.getTime()), ...ops.map(o => (o.at ?? berlinDateTimeToUtc(o.date, '19:00')).getTime())])].sort((a, b) => a - b)
}

const opStart = (o: { startsAt: Date | null, date: string }) => (o.startsAt ?? berlinDateTimeToUtc(o.date, '19:00')).getTime()

export interface MemberSanctions {
  state: SanctionState
  absences: UnexcusedAbsence[]
  resets: { id: number, at: number, lift: boolean, by: string }[]
  manual: (ManualSanctionInput & { by: string, offenseRecordId: number | null })[]
}

/** Staffel und Sanktionen mit Wirkung mehrerer Personen */
export async function sanctionStates(db: Db, memberIds: number[], opts: { master?: MissionMaster } = {}): Promise<Map<number, MemberSanctions>> {
  const out = new Map<number, MemberSanctions>()
  const ids = [...new Set(memberIds)]
  if (!ids.length) return out
  const master = opts.master ?? await loadMaster(db)
  const [{ rules }, abs, resets, manual] = await Promise.all([
    sanctionSettings(db),
    db.select({ memberId: s.absence.memberId, roleId: s.absence.roleId, kind: s.absence.kind, title: s.operation.title, date: s.operation.date, startsAt: s.operation.startsAt })
      .from(s.absence).innerJoin(s.aar, eq(s.aar.id, s.absence.aarId)).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
      .where(and(inArray(s.absence.memberId, ids), eq(s.absence.status, 'unexcused'))),
    db.select({ id: s.sanctionReset.id, memberId: s.sanctionReset.memberId, at: s.sanctionReset.at, lift: s.sanctionReset.lift, by: s.member.callsign })
      .from(s.sanctionReset).leftJoin(s.member, eq(s.member.id, s.sanctionReset.byId)).where(inArray(s.sanctionReset.memberId, ids)),
    db.select({ id: s.sanctionManual.id, memberId: s.sanctionManual.memberId, at: s.sanctionManual.at, reason: s.sanctionManual.reason, revokedAt: s.sanctionManual.revokedAt, offenseRecordId: s.sanctionManual.offenseRecordId, by: s.member.callsign })
      .from(s.sanctionManual).leftJoin(s.member, eq(s.member.id, s.sanctionManual.byId)).where(inArray(s.sanctionManual.memberId, ids)),
  ])
  const effects = manual.length ? await db.select().from(s.sanctionEffect).where(inArray(s.sanctionEffect.sanctionId, manual.map(m => m.id))) : []
  const effectRoles = effects.length ? await db.select().from(s.sanctionEffectRole).where(inArray(s.sanctionEffectRole.effectId, effects.map(e => e.id))) : []
  const needStarts = effects.some(e => (e.kind === 'ban' || e.kind === 'noup') && e.events)
  const starts = needStarts ? await missionStarts(db) : []
  const areaRoles = (roleId: number) => {
    const a = master.roles.get(roleId)?.areaId
    if (a == null) return { ids: [roleId], label: master.roleName(roleId) }
    return { ids: master.roleList.filter(r => r.areaId === a).map(r => r.id), label: master.areas.find(x => x.id === a)?.name ?? master.roleName(roleId) }
  }
  for (const id of ids) {
    const absences: UnexcusedAbsence[] = abs.filter(a => a.memberId === id).map(a => ({
      at: opStart(a),
      title: a.title,
      date: formatGermanDate(a.date),
      roleId: a.kind === 'drill' ? null : a.roleId,
      roleName: a.roleId ? master.roleName(a.roleId) : '',
    }))
    const rs = resets.filter(r => r.memberId === id).map(r => ({ id: r.id, at: r.at.getTime(), lift: r.lift, by: r.by ?? '—' })).sort((a, b) => a.at - b.at)
    const man = manual.filter(m => m.memberId === id).map((m) => {
      const fx = effects.filter(e => e.sanctionId === m.id)
      const rolesOf = (eid: number) => effectRoles.filter(r => r.effectId === eid).map(r => r.roleId)
      const one = (k: string) => fx.find(e => e.kind === k)
      const w = one('wait')
      const b = one('block')
      const d = one('down')
      const ban = one('ban')
      const nu = one('noup')
      const label = (eid: number) => rolesOf(eid).map(master.roleName).join(', ')
      return {
        id: m.id,
        at: m.at.getTime(),
        why: m.reason,
        by: m.by ?? '—',
        revoked: !!m.revokedAt,
        offenseRecordId: m.offenseRecordId,
        wait: w ? { hours: w.hours ?? 0, days: w.days ?? 0 } : null,
        block: b ? { roleIds: rolesOf(b.id), days: b.days ?? 0, label: label(b.id) } : null,
        down: d ? { roleIds: rolesOf(d.id), days: d.days ?? 0, mode: (d.downMode ?? 'step') as DownMode, label: label(d.id) } : null,
        ban: ban ? { days: ban.days, events: ban.events } : null,
        noup: nu ? { days: nu.days, events: nu.events } : null,
      }
    })
    out.set(id, { state: sanctionWindows({ absences, resets: rs, manual: man, rules, areaRoles, missionStarts: starts }), absences, resets: rs, manual: man })
  }
  return out
}

/** Freigabe-Anpassung je Person zum Missionsbeginn (SR-26, SA-04, SA-05, SA-23) */
export async function sanctionAdjusters(db: Db, memberIds: number[], at: Date, master?: MissionMaster) {
  const states = await sanctionStates(db, memberIds, { master })
  const out = new Map<number, (roleId: number, code: UnlockCode) => UnlockCode>()
  for (const [id, st] of states) {
    const A = sanctionAt(st.state.list, at.getTime())
    if (!A.block.size && !A.down.size && !A.noup) continue
    out.set(id, (roleId, code) => sanctionedUnlock(code, roleId, A))
  }
  return out
}

/** Event-Sperre zum Missionsbeginn und Wartezeit zur Öffnung der Anmeldung (SR-21, SA-22) */
export async function sanctionGateInput(db: Db, memberId: number, m: { startsAt: Date, signupOpensAt: Date | null, publishedAt: Date | null }, master?: MissionMaster) {
  const st = (await sanctionStates(db, [memberId], { master })).get(memberId)
  if (!st) return {}
  const atStart = sanctionAt(st.state.list, m.startsAt.getTime())
  const openAt = (m.signupOpensAt ?? m.publishedAt)?.getTime()
  const atOpen = openAt != null ? sanctionAt(st.state.list, openAt) : null
  return {
    banUntil: atStart.ban ? new Date(Number.isFinite(atStart.ban.e) ? atStart.ban.e : 8.64e15) : null,
    banSrc: atStart.ban?.src ?? '',
    waitHours: atOpen?.waitHours ?? 0,
    waitSrc: atOpen?.waitSrc ?? '',
  }
}

/** Text zur Sperre wie in der Demo (`gateText`) */
export function gateText(g: { why?: string, until?: Date, hours?: number, src?: string }, fmt: (d: Date) => string): string {
  if (g.why === 'left') return 'Du bist entlassen und kannst dich nicht mehr anmelden.'
  if (g.why === 'running') return 'Die Mission läuft – Slots sind gesperrt. Ja, Später und Nein gehen weiter, ein eingetragener Slot bleibt.'
  if (g.why === 'ban') return `Event-Sperre${g.src ? ` (${g.src})` : ''}: Für diese Mission kannst du dich nicht anmelden.`
  if (g.why === 'wait' && g.until) return `Sanktion: Du kannst dich erst ab ${fmt(g.until)} Uhr slotten (+${String(g.hours ?? 0).replace('.', ',')} h nach Öffnung der Anmeldung${g.src ? ` – ${g.src}` : ''}).`
  return ''
}

/* ------------------------------------------------------------------ Sanktion mit Wirkung, Zähler (DO-20, DO-21, DO-26, DO-27) */

export interface EffectInput {
  wait?: { hours: number, days: number } | null
  block?: { roleIds: number[], days: number } | null
  down?: { roleIds: number[], days: number, mode: DownMode } | null
}

async function insertManual(db: Db, actorId: number | null, memberId: number, reason: string, fx: EffectInput & { ban?: { days?: number | null, events?: number | null } | null, noup?: { days?: number | null, events?: number | null } | null }, offenseRecordId: number | null = null) {
  const [res] = await db.insert(s.sanctionManual).values({ memberId, byId: actorId, reason: reason.slice(0, 1024), offenseRecordId })
  const id = (res as { insertId: number }).insertId
  const add = async (kind: 'wait' | 'block' | 'down' | 'ban' | 'noup', v: { hours?: number | null, days?: number | null, events?: number | null, downMode?: 'step' | 'revoke' }, roleIds: number[] = []) => {
    const [r] = await db.insert(s.sanctionEffect).values({ sanctionId: id, kind, hours: v.hours ?? null, days: v.days ?? null, events: v.events ?? null, downMode: v.downMode ?? null })
    const eid = (r as { insertId: number }).insertId
    if (roleIds.length) await db.insert(s.sanctionEffectRole).values([...new Set(roleIds)].map(roleId => ({ effectId: eid, roleId })))
  }
  if (fx.wait) await add('wait', { hours: fx.wait.hours, days: fx.wait.days })
  if (fx.block) await add('block', { days: fx.block.days }, fx.block.roleIds)
  if (fx.down) await add('down', { days: fx.down.days, downMode: fx.down.mode }, fx.down.roleIds)
  if (fx.ban) await add('ban', { days: fx.ban.days ?? null, events: fx.ban.events ?? null })
  if (fx.noup) await add('noup', { days: fx.noup.days ?? null, events: fx.noup.events ?? null })
  return id
}

export interface RecordEntryInput {
  kind: 'SANKTION' | 'ENTLASSUNG' | 'SONSTIGES'
  date: string
  text: string
  measure?: string
  effects?: EffectInput | null
}

const fmtNum = (n: number) => String(n).replace('.', ',')

/**
 * Eintrag „Sanktion · Entlassung · Sonstiges“ (DO-20). Sanktion optional mit Wirkung (nur mit „Sanktionen verhängen“):
 * gilt sofort, zählt nicht als unentschuldigtes Fehlen. Entlassung trägt aus kommenden Missionen aus.
 */
export async function addRecordEntry(db: Db, v: SanctionViewer, memberId: number, input: RecordEntryInput, now = new Date()) {
  if (ownDossierLocked(v.id === memberId, v.isSuperuser)) throw new ServiceError('In die eigene Dienstakte kann man nichts eintragen.', 403)
  const P = perms(v)
  const text = input.text.trim()
  if (!text) throw new ServiceError('Bitte einen Text eingeben.', 400)
  const fx = input.kind === 'SANKTION' ? input.effects ?? null : null
  const any = !!(fx && (fx.wait || fx.block || fx.down))
  if (any && !P.includes('person.sanction')) throw new ServiceError('Sanktionen mit Wirkung braucht „Sanktionen verhängen & Zähler zurücksetzen“.', 403)
  if (!P.includes('person.records') && !(any && P.includes('person.sanction'))) throw new ServiceError('Keine Berechtigung.', 403)
  const ef: string[] = []
  if (any) {
    const master = await loadMaster(db)
    const roleOk = (ids: number[]) => ids.length && ids.every(id => master.roles.has(id))
    if (fx!.wait && !(fx!.wait.hours > 0 && fx!.wait.days > 0)) throw new ServiceError('Wartezeit: Stunden und Tage angeben.', 400)
    if (fx!.block && !(roleOk(fx!.block.roleIds) && fx!.block.days > 0)) throw new ServiceError('Rollensperre: Rolle(n) und Tage angeben.', 400)
    if (fx!.down && !(roleOk(fx!.down.roleIds) && fx!.down.days > 0)) throw new ServiceError('Herabstufung: Rolle(n) und Tage angeben.', 400)
    if (fx!.wait) ef.push(`Wartezeit +${fmtNum(fx!.wait.hours)} h für ${fx!.wait.days} Tage`)
    if (fx!.block) ef.push(`Rollensperre ${fx!.block.roleIds.map(master.roleName).join(', ')} für ${fx!.block.days} Tage`)
    if (fx!.down) ef.push(`Herabstufung ${fx!.down.roleIds.map(master.roleName).join(', ')}${fx!.down.mode === 'revoke' ? ' (entzogen)' : ' (eine Stufe)'} für ${fx!.down.days} Tage`)
  }
  if (input.kind === 'ENTLASSUNG') {
    if (!P.includes('person.records')) throw new ServiceError('Keine Berechtigung.', 403)
    const ok = await dischargeMember(db, v, memberId, text, { date: input.date }, now)
    if (!ok) throw new ServiceError('Die Person ist bereits entlassen.', 409)
    return { text: 'Entlassen – aus kommenden Missionen ausgetragen und als entlassen markiert.' }
  }
  let txt = `${input.kind === 'SANKTION' ? 'Sanktion – ' : ''}${text}${input.kind === 'SANKTION' && input.measure?.trim() ? ` – Maßnahme: ${input.measure.trim()}` : ''}`
  if (any) {
    await insertManual(db, v.id, memberId, text, fx!)
    txt += ` – Wirkung: ${ef.join(', ')}`
  }
  await logRecord(db, memberId, input.kind, `${txt} · durch ${v.callsign}`, v, input.date)
  await db.insert(s.auditLog).values({ actorId: v.id, action: 'member.record', entity: 'member', entityId: String(memberId), data: { kind: input.kind, effects: any } })
  return { text: any ? 'Sanktion verhängt und in der Dienstakte eingetragen.' : 'In der Dienstakte eingetragen.' }
}

/** Zähler für unentschuldigtes Fehlen zurücksetzen (SA-03), optional laufende Sanktionen aufheben (auch manuelle) */
export async function resetCounter(db: Db, v: SanctionViewer, memberId: number, lift: boolean, now = new Date()) {
  if (ownDossierLocked(v.id === memberId, v.isSuperuser)) throw new ServiceError('Den eigenen Zähler kann man nicht zurücksetzen.', 403)
  if (!perms(v).includes('person.sanction')) throw new ServiceError('Keine Berechtigung.', 403)
  await db.insert(s.sanctionReset).values({ memberId, byId: v.id, lift, at: now })
  await logRecord(db, memberId, 'SANKTION', `Zähler für unentschuldigtes Fehlen zurückgesetzt${lift ? ' – laufende Sanktionen aufgehoben' : ''} · durch ${v.callsign}`, v)
}

/* ------------------------------------------------------------------ Sanktionsmatrix */

async function recordsOf(db: Db, memberIds: number[]) {
  if (!memberIds.length) return []
  return db.select().from(s.offenseRecord).where(inArray(s.offenseRecord.memberId, memberIds))
}

const recInput = (r: typeof s.offenseRecord.$inferSelect): OffenseRecordInput => ({ id: r.id, offenseId: r.offenseId, stage: r.stage, at: r.at.getTime(), revoked: !!r.revokedAt })

/** Ist die Person Zeus der Mission bzw. des Einsatzes? (SA-12) */
async function isZeusOf(db: Db, memberId: number, ref: { missionId?: number | null, operationId?: number | null }): Promise<boolean> {
  let missionId = ref.missionId ?? null
  if (!missionId && ref.operationId) {
    const z = await db.select({ id: s.operationZeus.memberId }).from(s.operationZeus).where(eq(s.operationZeus.operationId, ref.operationId))
    if (z.some(x => x.id === memberId)) return true
    missionId = (await db.select({ id: s.operation.missionId }).from(s.operation).where(eq(s.operation.id, ref.operationId)))[0]?.id ?? null
  }
  if (!missionId) return false
  const st = await loadMissionState(db, missionId)
  return !!st?.zeusIds.includes(memberId)
}

export interface ImposeInput {
  offenseId: number
  /** Vergehen in dieser Mission (`m:<id>`) bzw. diesem Einsatz (`o:<id>`) */
  missionId?: number | null
  operationId?: number | null
  reason: string
  penalties: PenaltyParams[]
}

async function penaltyNames(db: Db) {
  const [matrix, master, ranks] = await Promise.all([loadMatrix(db), loadMaster(db), loadRanks(db)])
  return {
    matrix,
    master,
    ranks,
    names: {
      penalty: (c: string) => matrix.penalties.find(p => p.code === c)?.name ?? c,
      area: (id: number) => master.areas.find(a => a.id === id)?.name ?? '',
      role: (id: number) => master.roleName(id),
      rank: (id: number) => ranks.byId.get(id)?.name ?? '—',
    },
  }
}

/** Vorschlag für das Formular „Sanktion nach Matrix“: Stufe, Punkte, Ebene */
export async function matrixProposal(db: Db, v: SanctionViewer, memberId: number, offenseId: number, ref: { missionId?: number | null, operationId?: number | null } = {}, now = new Date()) {
  const [{ matrix: cfg }, matrix, recs] = await Promise.all([sanctionSettings(db), loadMatrix(db), recordsOf(db, [memberId])])
  const o = matrix.offenses.find(x => x.id === offenseId)
  if (!o) throw new ServiceError('Unbekanntes Vergehen.', 400)
  const R = recs.map(recInput)
  const stage = offenseStage(R, o.id, cfg, now.getTime())
  const st = o.stages[stage - 1] ?? o.stages[0]!
  const cur = offenseDecay(R, cfg, now.getTime()).total
  const add = stagePoints(cfg, stage)
  const mine = sanctionLevelOf(perms(v), await isZeusOf(db, v.id, ref))
  return { offense: o, stage, cfg: st, points: cur, add, limit: cfg.limit, may: mine >= st.level, myLevel: mine }
}

/** Vergehen nach Matrix verhängen (DO-19, SA-17): Stufe schlägt das Portal vor, Ebene prüft der Server */
export async function imposeOffense(db: Db, v: SanctionViewer, memberId: number, input: ImposeInput, now = new Date()) {
  if (ownDossierLocked(v.id === memberId, v.isSuperuser)) throw new ServiceError('Sich selbst kann man nicht sanktionieren.', 403)
  const [m] = await db.select({ id: s.member.id, rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, memberId))
  if (!m) throw new ServiceError('Mitglied nicht gefunden.', 404)
  const p = await matrixProposal(db, v, memberId, input.offenseId, input, now)
  if (!p.may) throw new ServiceError(`Für Stufe ${p.stage} braucht es mindestens die Ebene „${p.cfg.levelName}“.`, 403)
  if (!input.penalties.length) throw new ServiceError('Bitte mindestens eine Strafe wählen (oder Verwarnung).', 400)
  const { matrix, master, ranks, names } = await penaltyNames(db)
  const pens = input.penalties.map(x => ({ ...x }))
  for (const q of pens) {
    if (!p.cfg.allowed.includes(q.code)) throw new ServiceError(`${q.code} ist für diese Stufe nicht vorgesehen.`, 400)
    const eff = matrix.penalties.find(x => x.code === q.code)?.effect ?? 'none'
    if (eff === 'hE' || eff === 'hA') {
      if (!(q.hours != null && q.hours > 0)) throw new ServiceError(`${q.code}: Stunden angeben.`, 400)
      if (q.areaId == null || !master.areas.some(a => a.id === q.areaId)) q.areaId = master.areas[0]?.id ?? null
    }
    if (eff === 'ban' || eff === 'noup' || eff === 'roles') {
      if (!((q.days ?? 0) > 0 || (eff !== 'roles' && (q.events ?? 0) > 0))) throw new ServiceError(`${q.code}: Dauer angeben.`, 400)
      if (eff === 'roles' && !(q.roleIds?.length && q.roleIds.every(id => master.roles.has(id)))) throw new ServiceError(`${q.code}: Rolle(n) wählen.`, 400)
    }
    if (eff === 'rlock' && !((q.weeks ?? 0) > 0 || q.noEarly)) throw new ServiceError(`${q.code}: Wochen angeben.`, 400)
    if (eff === 'credits') {
      if (!(q.credits != null && Number.isInteger(q.credits) && q.credits > 0 && q.credits <= 100_000)) throw new ServiceError(`${q.code}: Betrag in Credits angeben (ganze Zahl über 0).`, 400)
      const err = await sanctionCreditsError(db, memberId)
      if (err) throw new ServiceError(`${q.code}: ${err}`, 409)
    }
    if (eff === 'degrade') {
      const cur = m.rankId ? ranks.byId.get(m.rankId) : null
      const to = q.rankId ? ranks.byId.get(q.rankId) : null
      if (!cur || !to || !lowerRank(cur, to)) throw new ServiceError(`${q.code}: kein niedrigerer Rang.`, 400)
    }
  }
  const why = input.reason.trim().slice(0, 1024)
  const [res] = await db.insert(s.offenseRecord).values({
    memberId, offenseId: p.offense.id, stage: p.stage, at: now, byId: v.id, byName: v.callsign, reason: why,
    missionId: input.missionId ?? null, operationId: input.operationId ?? null,
  })
  const recordId = (res as { insertId: number }).insertId
  await applyPenalties(db, v, v.callsign, memberId, recordId, p.offense.name, pens, now)
  await logRecord(db, memberId, 'SANKTION', `Matrix: ${p.offense.name} – Stufe ${p.stage} (+${p.add} Punkte): ${pens.map(x => penaltyText(x, names)).join('; ')}${why ? ` – ${why}` : ''} · durch ${v.callsign}`, v)
  await db.insert(s.auditLog).values({ actorId: v.id, action: 'offense.impose', entity: 'offense_record', entityId: String(recordId), data: { memberId, offense: p.offense.key, stage: p.stage } })
  await queueSanctionMessage(db, { memberId, recordId, auto: false }, now)
  return { recordId, stage: p.stage, message: await offenseMessageOf(db, memberId, recordId) }
}

/** Niedrigerer Rang für eine Degradierung: in derselben Rangtabelle darunter, sonst in einer früheren Laufbahn (Laufbahnwechsel) */
function lowerRank(cur: RankInfo, to: RankInfo): boolean {
  return to.trackId === cur.trackId ? to.sort < cur.sort : to.trackSort < cur.trackSort && to.key < cur.key
}

/** Laufbahnwechsel durch Degradierung bzw. deren Rücknahme, mit Akteneintrag LAUFBAHN */
async function changeCareer(db: Db, actor: Actor | null, memberId: number, fromId: number | null, toId: number, why: string, by: string) {
  const rows = await db.select({ id: s.career.id, name: s.career.name }).from(s.career)
  const name = (id: number | null) => rows.find(c => c.id === id)?.name ?? '–'
  await db.update(s.member).set({ careerId: toId }).where(eq(s.member.id, memberId))
  await logRecord(db, memberId, 'LAUFBAHN', `Laufbahnwechsel: ${name(fromId)} → ${name(toId)} (${why}) · durch ${by}`, actor)
  return true
}

/** Strafen anwenden und ihre Wirkungen für die Rücknahme merken (Demo `applyPens`) */
async function applyPenalties(db: Db, actor: Actor | null, byName: string, memberId: number, recordId: number, offName: string, pens: PenaltyParams[], now: Date) {
  const matrix = await loadMatrix(db)
  for (const q of pens) {
    const pen = matrix.penalties.find(x => x.code === q.code)
    if (!pen) continue
    const effects: Record<string, unknown> = {}
    const eff = pen.effect
    if ((eff === 'hE' || eff === 'hA') && q.hours && q.areaId != null) {
      const [r] = await db.insert(s.specialTime).values({ memberId, kind: eff === 'hA' ? 'training' : 'operation', areaId: q.areaId, hours: -Math.abs(q.hours), reason: `Sanktion ${q.code} – ${offName}`.slice(0, 512), byId: actor?.id ?? null, offenseRecordId: recordId, at: now })
      effects.specialTimeId = (r as { insertId: number }).insertId
    }
    if (eff === 'rlock') {
      const [mm] = await db.select({ lp: s.member.lastPromotionOn }).from(s.member).where(eq(s.member.id, memberId))
      const [r] = await db.insert(s.rankLock).values({ memberId, at: now, until: new Date(now.getTime() + (q.weeks ?? 0) * 7 * DAY), noEarly: !!q.noEarly, lastPromotionOn: mm?.lp ?? null, offenseRecordId: recordId })
      effects.rankLockId = (r as { insertId: number }).insertId
    }
    if (eff === 'ban' || eff === 'noup' || eff === 'roles') {
      const dur = q.events ? { events: q.events } : { days: q.days || 7 }
      effects.sanctionId = await insertManual(db, actor?.id ?? null, memberId, `${offName} (${q.code})`, {
        ban: eff === 'ban' ? dur : null,
        noup: eff === 'noup' ? dur : null,
        block: eff === 'roles' ? { roleIds: q.roleIds ?? [], days: q.days || 7 } : null,
      }, recordId)
    }
    if (eff === 'credits' && q.credits) {
      // Punkteshop E10: ohne Konto (oder Credits aus) bleibt es beim Akteneintrag
      const entryId = await bookSanctionCredits(db, { memberId, recordId, penaltyId: pen.id, code: q.code, amount: q.credits, offName, byId: actor?.id ?? null }, now)
      if (entryId) effects.creditEntryId = entryId
    }
    if (eff === 'expel') {
      effects.expel = await dischargeMember(db, actor, memberId, `Sanktion ${q.code} – ${offName}`, { by: byName }, now)
    }
    if (eff === 'degrade' && q.rankId) {
      const [mm] = await db.select({ rankId: s.member.rankId, lp: s.member.lastPromotionOn, careerId: s.member.careerId }).from(s.member).where(eq(s.member.id, memberId))
      if (mm && mm.rankId !== q.rankId) {
        await promote(db, actor, memberId, { toRankId: q.rankId, kind: 'demotion', reason: `Sanktion ${q.code} – ${offName}`, by: byName, date: today(now) }, { skipChecks: true, announce: true })
        const toCareer = (await loadRanks(db)).byId.get(q.rankId)?.careerId ?? null
        const career = toCareer != null && toCareer !== mm.careerId ? await changeCareer(db, actor, memberId, mm.careerId, toCareer, `Sanktion ${q.code} – ${offName}`, byName) : null
        effects.degrade = { fromRankId: mm.rankId, toRankId: q.rankId, lastPromotionOn: mm.lp, ...(career ? { fromCareerId: mm.careerId, toCareerId: toCareer } : {}) }
      }
    }
    await db.insert(s.offenseRecordPenalty).values({ recordId, penaltyId: pen.id, params: { ...q } as Record<string, unknown>, effects })
  }
}

/** Rücknahme (SA-18 bis SA-20): alle Wirkungen; Degradierung nur, wenn der Rang seitdem gleich ist */
export async function revokeOffense(db: Db, v: SanctionViewer | null, memberId: number, recordId: number, opts: { system?: boolean } = {}, now = new Date()) {
  const [rec] = await db.select().from(s.offenseRecord).where(and(eq(s.offenseRecord.id, recordId), eq(s.offenseRecord.memberId, memberId)))
  if (!rec) throw new ServiceError('Eintrag nicht gefunden.', 404)
  if (rec.revokedAt) return
  const matrix = await loadMatrix(db)
  const o = matrix.offenses.find(x => x.id === rec.offenseId)
  const offName = o?.name ?? 'Sanktion'
  if (!opts.system) {
    if (!v) throw new ServiceError('Keine Berechtigung.', 403)
    if (ownDossierLocked(v.id === memberId, v.isSuperuser)) throw new ServiceError('Eine eigene Sanktion kann niemand selbst zurücknehmen.', 403)
    if (rec.imported) throw new ServiceError('Importierte Einträge kann man nicht zurücknehmen.', 409)
    const need = o?.stages[rec.stage - 1]?.level ?? 4
    if (sanctionLevelOf(perms(v), await isZeusOf(db, v.id, rec)) < need) throw new ServiceError('Für die Rücknahme braucht es mindestens die Ebene dieser Stufe.', 403)
  }
  const by = opts.system ? 'System' : v!.callsign
  const actor = opts.system ? null : v
  const pens = await db.select().from(s.offenseRecordPenalty).where(eq(s.offenseRecordPenalty.recordId, recordId))
  await db.update(s.offenseRecord).set({ revokedAt: now, revokedById: actor?.id ?? null }).where(eq(s.offenseRecord.id, recordId))
  const specials = await db.select().from(s.specialTime).where(and(eq(s.specialTime.offenseRecordId, recordId), sql`${s.specialTime.hours} < 0`))
  for (const x of specials) {
    await db.insert(s.specialTime).values({ memberId, kind: x.kind, areaId: x.areaId, hours: -Number(x.hours), reason: `Rücknahme Sanktion – ${offName}`.slice(0, 512), byId: actor?.id ?? null, offenseRecordId: recordId, at: now })
  }
  await db.update(s.sanctionManual).set({ revokedAt: now }).where(and(eq(s.sanctionManual.offenseRecordId, recordId), isNull(s.sanctionManual.revokedAt)))
  await db.update(s.rankLock).set({ revokedAt: now }).where(and(eq(s.rankLock.offenseRecordId, recordId), isNull(s.rankLock.revokedAt)))
  for (const p of pens) {
    if ((p.effects as { creditEntryId?: number } | null)?.creditEntryId) {
      await revokeSanctionCredits(db, { memberId, recordId, penaltyId: p.penaltyId, offName, byId: actor?.id ?? null }, now)
    }
    const fx = (p.effects ?? {}) as { expel?: boolean, degrade?: { fromRankId: number | null, toRankId: number, lastPromotionOn: string | null, fromCareerId?: number | null, toCareerId?: number } }
    if (fx.expel) await reinstateMember(db, actor, memberId, by)
    const dg = fx.degrade
    if (dg) {
      const [mm] = await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, memberId))
      const ranks = await loadRanks(db)
      const name = (id: number | null | undefined) => (id ? ranks.byId.get(id)?.name ?? '—' : '—')
      if (mm?.rankId === dg.toRankId && dg.fromRankId) {
        await promote(db, actor, memberId, { toRankId: dg.fromRankId, kind: 'regular', reason: `Rücknahme Sanktion – ${offName}`, label: 'Rücknahme der Degradierung', by, date: today(now) }, { skipChecks: true, announce: 'revert' })
        await db.update(s.member).set({ lastPromotionOn: dg.lastPromotionOn }).where(eq(s.member.id, memberId))
        if (dg.toCareerId != null && dg.fromCareerId != null) {
          const [now2] = await db.select({ careerId: s.member.careerId }).from(s.member).where(eq(s.member.id, memberId))
          if (now2?.careerId === dg.toCareerId) await changeCareer(db, actor, memberId, dg.toCareerId, dg.fromCareerId, `Rücknahme Sanktion – ${offName}`, by)
        }
      }
      else {
        await logRecord(db, memberId, 'SANKTION', `Degradierung nicht zurückgenommen: Rang wurde seitdem geändert (${name(dg.fromRankId)} → ${name(dg.toRankId)} → ${name(mm?.rankId)}) – bitte von Hand prüfen · durch ${by}`, actor, undefined, rec.operationId)
      }
    }
  }
  await logRecord(db, memberId, 'SANKTION', `Sanktion zurückgenommen: ${offName} (Stufe ${rec.stage}) · durch ${by}`, actor, undefined, rec.operationId)
  if (actor) await db.insert(s.auditLog).values({ actorId: actor.id, action: 'offense.revoke', entity: 'offense_record', entityId: String(recordId), data: { memberId } })
}

/** Mitteilung zum Kopieren (Demo `offMsg`) */
export async function offenseMessageOf(db: Db, memberId: number, recordId: number) {
  const [rec] = await db.select({
    id: s.offenseRecord.id, offenseId: s.offenseRecord.offenseId, stage: s.offenseRecord.stage, reason: s.offenseRecord.reason, byId: s.offenseRecord.byId, byName: s.offenseRecord.byName,
    missionTitle: s.mission.title, missionStart: s.mission.startsAt, opTitle: s.operation.title, opDate: s.operation.date,
  }).from(s.offenseRecord)
    .leftJoin(s.mission, eq(s.mission.id, s.offenseRecord.missionId))
    .leftJoin(s.operation, eq(s.operation.id, s.offenseRecord.operationId))
    .where(and(eq(s.offenseRecord.id, recordId), eq(s.offenseRecord.memberId, memberId)))
  if (!rec) return ''
  const { matrix, names, ranks } = await penaltyNames(db)
  const [who] = await db.select({ callsign: s.member.callsign }).from(s.member).where(eq(s.member.id, memberId))
  const pens = await db.select({ code: s.penalty.code, params: s.offenseRecordPenalty.params }).from(s.offenseRecordPenalty)
    .innerJoin(s.penalty, eq(s.penalty.id, s.offenseRecordPenalty.penaltyId)).where(eq(s.offenseRecordPenalty.recordId, recordId))
  let by: { callsign: string, rank?: string | null, post?: string | null } = { callsign: rec.byName || '—' }
  if (rec.byId) {
    const [b] = await db.select({ callsign: s.member.callsign, rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, rec.byId))
    const [post] = await db.select({ name: s.post.name }).from(s.memberPost).innerJoin(s.post, eq(s.post.id, s.memberPost.postId)).where(eq(s.memberPost.memberId, rec.byId)).orderBy(asc(s.post.sort)).limit(1)
    if (b) by = { callsign: b.callsign, rank: b.rankId ? ranks.byId.get(b.rankId)?.name ?? null : null, post: post?.name ?? null }
  }
  const title = rec.missionTitle ? `${rec.missionTitle} (${formatGermanDate(berlinDate(rec.missionStart!))})` : rec.opTitle ? `${rec.opTitle} (${formatGermanDate(rec.opDate!)})` : null
  const list = pens.map(p => ({ ...(p.params as PenaltyParams | null ?? {}), code: p.code }))
  return offenseMessage({
    name: who?.callsign ?? '',
    offense: matrix.offenses.find(o => o.id === rec.offenseId)?.name ?? 'Vergehen',
    stage: rec.stage,
    missionTitle: title,
    reason: rec.reason,
    penalties: list.filter(p => p.code !== 'VW').map(p => penaltyText(p, names)),
    onlyWarning: list.length > 0 && list.every(p => p.code === 'VW'),
    by,
  })
}

/* ------------------------------------------------------------------ Automatisch aus dem AAR (SA-10, SA-21) */

/**
 * Unentschuldigt bei Manöver oder Ausbildung → Vergehen mit automatischer Strafe; nicht mehr unentschuldigt →
 * automatische Einträge zurücknehmen. Hauptevents/Offduties: keine Strafe, nur der Prüfhinweis (SA-08).
 */
export async function syncAutoOffense(db: Db, operationId: number, memberId: number, now = new Date()) {
  const [op] = await db.select({ id: s.operation.id, type: s.operation.type, title: s.operation.title, date: s.operation.date, startsAt: s.operation.startsAt, endsAt: s.operation.endsAt, duration: s.operation.durationHours, missionId: s.operation.missionId })
    .from(s.operation).where(eq(s.operation.id, operationId))
  if (!op) return
  const [a] = await db.select({ status: s.absence.status }).from(s.absence).innerJoin(s.aar, eq(s.aar.id, s.absence.aarId))
    .where(and(eq(s.aar.operationId, operationId), eq(s.absence.memberId, memberId)))
  const auto = await db.select({ id: s.offenseRecord.id }).from(s.offenseRecord)
    .where(and(eq(s.offenseRecord.memberId, memberId), eq(s.offenseRecord.operationId, operationId), isNull(s.offenseRecord.byId), eq(s.offenseRecord.byName, SYSTEM), isNull(s.offenseRecord.revokedAt)))
  if (a?.status !== 'unexcused') {
    for (const r of auto) await revokeOffense(db, null, memberId, r.id, { system: true }, now)
    return
  }
  if (auto.length) return
  const source = op.type === 'drill' ? 'drill_absence' : op.type === 'training' ? 'training_absence' : null
  if (!source) return
  const [matrix, { matrix: cfg }, recs, master] = await Promise.all([loadMatrix(db), sanctionSettings(db), recordsOf(db, [memberId]), loadMaster(db)])
  const o = matrix.offenses.find(x => x.autoSource === source)
  if (!o) return
  const stage = offenseStage(recs.map(recInput), o.id, cfg, now.getTime())
  const st = o.stages[stage - 1] ?? o.stages[0]!
  const dur = op.duration != null && Number(op.duration) > 0 ? Number(op.duration) : op.startsAt && op.endsAt ? Math.max(0, (op.endsAt.getTime() - op.startsAt.getTime()) / 36e5) || 4 : 4
  const trainingArea = op.missionId ? (await db.select({ areaId: s.missionTraining.areaId }).from(s.missionTraining).where(eq(s.missionTraining.missionId, op.missionId)))[0]?.areaId ?? null : null
  const pens = autoPenaltyParams(st.auto, { durationHours: dur, trainingAreaId: trainingArea, mainAreaId: master.areas[0]?.id ?? 0 })
  const mtitle = `${op.title} (${formatGermanDate(op.date)})`
  const [res] = await db.insert(s.offenseRecord).values({
    memberId, offenseId: o.id, stage, at: now, byId: null, byName: SYSTEM, reason: `Automatisch: unentschuldigt gefehlt bei ${mtitle}`, operationId, missionId: op.missionId,
  })
  const recordId = (res as { insertId: number }).insertId
  await applyPenalties(db, null, SYSTEM, memberId, recordId, o.name, pens, now)
  const { names } = await penaltyNames(db)
  await logRecord(db, memberId, 'SANKTION', `Matrix: ${o.name} – Stufe ${stage} (+${stagePoints(cfg, stage)} Punkte)${pens.length ? ` – ${pens.map(p => penaltyText(p, names)).join('; ')}` : ''} · automatisch`, null, undefined, operationId)
  await queueSanctionMessage(db, { memberId, recordId, auto: true, eventEnd: op.endsAt ?? op.startsAt ?? new Date(`${op.date}T22:00:00Z`) }, now)
}

/** Alle Fehlen eines Einsatzes abgleichen (nach dem AAR und der Nachbearbeitung) */
export async function syncAutoOffensesOf(db: Db, operationId: number, memberIds: number[], now = new Date()) {
  for (const id of [...new Set(memberIds)]) await syncAutoOffense(db, operationId, id, now)
}

/* ------------------------------------------------------------------ Hinweis wiederholtes Fehlen (AA-21, AA-22) */

export async function absenceAlerts(db: Db, now = new Date()) {
  const { alert } = await sanctionSettings(db)
  if (!alert.types.length) return []
  const members = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
  const ops = await db.select({ id: s.operation.id, type: s.operation.type, title: s.operation.title, date: s.operation.date, startsAt: s.operation.startsAt }).from(s.operation).where(inArray(s.operation.type, alert.types))
  if (!ops.length) return []
  const opIds = ops.map(o => o.id)
  const [parts, abs, acks] = await Promise.all([
    db.select({ memberId: s.participation.memberId, operationId: s.participation.operationId }).from(s.participation).where(inArray(s.participation.operationId, opIds)),
    db.select({ memberId: s.absence.memberId, operationId: s.aar.operationId, status: s.absence.status }).from(s.absence).innerJoin(s.aar, eq(s.aar.id, s.absence.aarId)).where(inArray(s.aar.operationId, opIds)),
    db.select().from(s.absenceAck),
  ])
  const opById = new Map(ops.map(o => [o.id, o]))
  const out: { memberId: number, name: string, msgs: string[], signature: string, last: string }[] = []
  for (const m of members) {
    const ev = new Map<number, AlertEvent>()
    const add = (opId: number, state: AlertEvent['state']) => {
      const o = opById.get(opId)
      if (!o) return
      ev.set(opId, { operationId: o.id, at: opStart(o), title: o.title, date: formatGermanDate(o.date), type: o.type, state })
    }
    for (const p of parts) if (p.memberId === m.id) add(p.operationId, 'present')
    for (const a of abs) if (a.memberId === m.id) add(a.operationId, a.status)
    const res = absenceAlert(m.callsign, [...ev.values()], alert, now.getTime())
    if (!res) continue
    if (acks.some(x => x.memberId === m.id && x.signature === res.signature)) continue
    out.push({ memberId: m.id, name: m.callsign, ...res })
  }
  return out
}

export async function ackAbsenceAlert(db: Db, actor: Actor, memberId: number, signature: string) {
  await db.insert(s.absenceAck).values({ memberId, signature: signature.slice(0, 128), ackedById: actor.id }).onDuplicateKeyUpdate({ set: { ackedById: actor.id } })
}

/** Darf jemand die Hinweise sehen? (person.sanction oder eine Sanktionsebene) */
export function seesAbsenceAlerts(p: readonly string[]): boolean {
  return p.includes('person.sanction') || ['sanc.kpf', 'sanc.stv', 'sanc.zeus', 'sanc.zgf'].some(k => p.includes(k))
}

/* ------------------------------------------------------------------ Punkteabbau (Job sanctions:decay, SA-15) */

/** Vollständig abgebaute Einträge markieren und in der Akte vermerken; liefert die Anzahl */
export async function decayOffenses(db: Db, now = new Date()) {
  const { matrix: cfg } = await sanctionSettings(db)
  const open = await db.select({ memberId: s.offenseRecord.memberId }).from(s.offenseRecord).where(and(isNull(s.offenseRecord.revokedAt), isNull(s.offenseRecord.decayedAt))).groupBy(s.offenseRecord.memberId)
  if (!open.length) return 0
  const [matrix, recs] = await Promise.all([loadMatrix(db), recordsOf(db, open.map(o => o.memberId))])
  let n = 0
  for (const { memberId } of open) {
    const mine = recs.filter(r => r.memberId === memberId)
    const d = offenseDecay(mine.map(recInput), cfg, now.getTime())
    for (const r of mine) {
      const gone = d.goneAt.get(r.id)
      if (r.revokedAt || r.decayedAt || gone == null) continue
      await db.update(s.offenseRecord).set({ decayedAt: new Date(gone) }).where(and(eq(s.offenseRecord.id, r.id), isNull(s.offenseRecord.decayedAt)))
      const name = matrix.offenses.find(o => o.id === r.offenseId)?.name ?? 'Vergehen'
      await logRecord(db, memberId, 'SANKTION', `Sanktionspunkte abgebaut: ${name} (Stufe ${r.stage}) vom ${formatGermanDate(berlinDate(r.at))} · automatisch`, null, berlinDate(new Date(gone)), r.operationId)
      n++
    }
  }
  return n
}

/* ------------------------------------------------------------------ Dossier: Sanktionen-Box und Matrix-Übersicht */

const fmtD = (ms: number) => (Number.isFinite(ms) ? formatGermanDate(berlinDate(new Date(ms))) : 'auf Weiteres')

/** Sanktionen-Box (DO-26): laufende Sanktionen, Zähler, Fehlen je Rolle, Verlauf */
export async function sanctionBox(db: Db, memberId: number, now = new Date()) {
  const master = await loadMaster(db)
  const [st, { rules }] = await Promise.all([sanctionStates(db, [memberId], { master }), sanctionSettings(db)])
  const S = st.get(memberId)!
  const t = now.getTime()
  let act = S.state.list.filter(w => w.s <= t && t < w.e)
  // Wartezeiten: eine kürzere, die nicht länger läuft als eine höhere, ist überdeckt
  act = act.filter(w => w.kind !== 'wait' || !act.some(o => o !== w && o.kind === 'wait' && (o.hours ?? 0) >= (w.hours ?? 0) && o.e >= w.e && ((o.hours ?? 0) > (w.hours ?? 0) || o.e > w.e || act.indexOf(o) < act.indexOf(w))))
  const active = act.sort((a, b) => a.e - b.e).map(w => ({
    kind: w.kind,
    text: w.kind === 'wait'
      ? `Wartezeit: +${fmtNum(w.hours ?? 0)} h nach Öffnung der Anmeldung`
      : w.kind === 'block'
        ? `Rollensperre: ${w.label}`
        : w.kind === 'down'
          ? `Herabstufung: ${w.label}${w.mode === 'revoke' ? ' (Freigabe entzogen)' : ' (eine Stufe)'}`
          : w.kind === 'ban' ? 'Event-Sperre: keine Anmeldung zu Missionen' : 'Sperrung Uptiering: 1st/2nd UP gelten als nicht freigeschaltet',
    until: Number.isFinite(w.e) ? `bis ${fmtD(w.e)}` : 'bis genügend Events stattgefunden haben',
    src: w.src,
  }))
  const first = firstRoleStageN(rules)
  const roles = [...S.state.roleCounts.entries()].map(([id, n]) => ({ role: master.roleName(id), n, danger: first != null && n >= first, next: nextRoleStageText(rules, n) })).sort((a, b) => a.role.localeCompare(b.role, 'de'))
  const hist = [
    ...S.resets.map(r => ({ ts: r.at, text: `Zähler zurückgesetzt${r.lift ? ', laufende Sanktionen aufgehoben' : ''} · durch ${r.by}` })),
    ...S.manual.filter(m => !m.offenseRecordId).map((m) => {
      const ef: string[] = []
      if (m.wait) ef.push(`Wartezeit +${fmtNum(m.wait.hours)} h für ${m.wait.days} Tage`)
      if (m.block) ef.push(`Rollensperre ${m.block.label} für ${m.block.days} Tage`)
      if (m.down) ef.push(`Herabstufung ${m.down.label} für ${m.down.days} Tage`)
      return { ts: m.at, text: `Sanktion: ${m.why}${ef.length ? ` – ${ef.join(', ')}` : ''} · durch ${m.by}${m.revoked ? ' (zurückgenommen)' : ''}` }
    }),
  ].sort((a, b) => b.ts - a.ts).map(h => ({ date: fmtD(h.ts), text: h.text }))
  const c = S.state.count
  return {
    active,
    count: `${c} ${c === 1 ? 'unentschuldigtes Fehlen' : 'unentschuldigte Fehlen'}${S.state.total !== c ? ` seit dem letzten Zurücksetzen (insgesamt ${S.state.total})` : ''}`,
    countValue: c,
    stage: nextStageText(rules, c),
    roles,
    hist,
    absences: S.absences,
  }
}

/** Matrix-Übersicht (DO-25) */
export async function matrixBox(db: Db, v: SanctionViewer, memberId: number, now = new Date()) {
  const [{ matrix: cfg }, matrix, recs] = await Promise.all([sanctionSettings(db), loadMatrix(db), recordsOf(db, [memberId])])
  const { names } = await penaltyNames(db)
  const d = offenseDecay(recs.map(recInput), cfg, now.getTime())
  const pens = recs.length
    ? await db.select({ recordId: s.offenseRecordPenalty.recordId, code: s.penalty.code, params: s.offenseRecordPenalty.params }).from(s.offenseRecordPenalty)
        .innerJoin(s.penalty, eq(s.penalty.id, s.offenseRecordPenalty.penaltyId)).where(inArray(s.offenseRecordPenalty.recordId, recs.map(r => r.id)))
    : []
  const zeusOf = new Map<string, boolean>()
  const self = ownDossierLocked(v.id === memberId, v.isSuperuser)
  const rows = []
  for (const r of [...recs].sort((a, b) => b.at.getTime() - a.at.getTime() || b.id - a.id)) {
    const o = matrix.offenses.find(x => x.id === r.offenseId)
    const full = stagePoints(cfg, r.stage)
    const rem = d.remaining.get(r.id) ?? full
    const k = `${r.missionId ?? ''}|${r.operationId ?? ''}`
    if (!zeusOf.has(k)) zeusOf.set(k, await isZeusOf(db, v.id, r))
    const need = o?.stages[r.stage - 1]?.level ?? 4
    const list = pens.filter(p => p.recordId === r.id).map(p => ({ ...(p.params as PenaltyParams | null ?? {}), code: p.code }))
    rows.push({
      id: r.id,
      date: fmtD(r.at.getTime()),
      name: o?.name ?? 'Vergehen',
      stage: `Stufe ${r.stage} · ${full} P.`,
      penalties: list.length ? list.map(p => penaltyText(p, names)).join('; ') : r.imported ? 'Import ohne Strafangabe' : '—',
      by: r.byName || '—',
      why: r.reason,
      state: r.revokedAt ? 'ZURÜCKGENOMMEN' : rem > 0 ? `AKTIV · noch ${rem} / ${full} P.` : `ABGEBAUT${d.goneAt.get(r.id) ? ` ${fmtD(d.goneAt.get(r.id)!)}` : ''}`,
      active: !r.revokedAt && rem > 0,
      canMessage: !r.imported && perms(v).includes('person.sanctions'),
      canRevoke: !self && !r.revokedAt && !r.imported && sanctionLevelOf(perms(v), zeusOf.get(k)) >= need,
    })
  }
  return {
    rows,
    points: d.total,
    head: `${d.total} ${d.total === 1 ? 'Punkt' : 'Punkte'} · Warnung ab ${cfg.limit}${d.next ? ` · nächster Abbau ${fmtD(d.next)}` : ''}`,
    warn: d.total >= cfg.limit,
    limit: cfg.limit,
    rule: `Stufe 1 = ${cfg.points[0]}, Stufe 2 = ${cfg.points[1]}, Stufe 3 = ${cfg.points[2]} Punkte · Abbau: 1 Punkt je ${cfg.decayDays} Tage, ältester Eintrag zuerst · je Vergehen eine Stufe zurück nach ${cfg.stageDays} Tagen ohne erneutes gleiches Vergehen · ${cfg.escalation}× dieselbe Stufe eines Vergehens → nächste Stufe`,
  }
}

/** Formular „Sanktion nach Matrix“ (DO-19): Vergehen, Missionen, Strafen, niedrigere Ränge */
export async function matrixFormData(db: Db, v: SanctionViewer, memberId: number, now = new Date()) {
  const [matrix, master, ranks, recs, { matrix: cfg }] = await Promise.all([loadMatrix(db), loadMaster(db), loadRanks(db), recordsOf(db, [memberId]), sanctionSettings(db)])
  const [m] = await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, memberId))
  const cur = m?.rankId ? ranks.byId.get(m.rankId) : null
  // Erst dieselbe Rangtabelle, dann frühere Laufbahnen (nächste zuerst) mit Laufbahnwechsel
  const lower = cur
    ? [...ranks.byId.values()].filter(r => lowerRank(cur, r))
        .sort((a, b) => Number(b.trackId === cur.trackId) - Number(a.trackId === cur.trackId) || b.trackSort - a.trackSort || b.sort - a.sort)
        .map(r => ({ id: r.id, name: r.name, track: r.trackName, careerChange: r.careerId !== cur.careerId }))
    : []
  const [upcoming, past] = await Promise.all([
    db.select({ id: s.mission.id, title: s.mission.title, startsAt: s.mission.startsAt }).from(s.mission)
      .where(and(eq(s.mission.status, 'published'), sql`${s.mission.startsAt} > ${now}`)).orderBy(asc(s.mission.startsAt)).limit(20),
    db.select({ id: s.operation.id, title: s.operation.title, date: s.operation.date }).from(s.operation).orderBy(desc(s.operation.date), desc(s.operation.id)).limit(12),
  ])
  const R = recs.map(recInput)
  const zeusMissions = new Set((await db.select({ id: s.missionZeus.missionId }).from(s.missionZeus).where(eq(s.missionZeus.memberId, v.id))).map(x => x.id))
  return {
    myLevel: sanctionLevelOf(perms(v)),
    anyZeus: zeusMissions.size > 0,
    points: offenseDecay(R, cfg, now.getTime()).total,
    limit: cfg.limit,
    pointsPerStage: cfg.points,
    offenses: matrix.offenses.map(o => ({ id: o.id, name: o.name, auto: !!o.autoSource, stage: offenseStage(R, o.id, cfg, now.getTime()), stages: o.stages })),
    penalties: matrix.penalties,
    missions: [
      ...upcoming.map(x => ({ value: `m:${x.id}`, label: `${x.title} · ${formatGermanDate(berlinDate(x.startsAt))}` })),
      ...past.map(x => ({ value: `o:${x.id}`, label: `${x.title} · ${formatGermanDate(x.date)} (vergangen)` })),
    ],
    areas: master.areas.map(a => ({ id: a.id, name: a.name })),
    roles: master.roleList.filter(r => !r.disabled).map(r => ({ id: r.id, name: r.name })),
    lowerRanks: lower,
  }
}

/** Fehlen als Zeilen der Dienstakte (FEHLEN) */
export async function absenceRecordRows(db: Db, memberId: number) {
  const rows = await db.select({ id: s.absence.id, status: s.absence.status, reason: s.absence.reason, roleLabel: s.absence.roleLabel, roleId: s.absence.roleId, title: s.operation.title, date: s.operation.date, operationId: s.operation.id, by: s.member.callsign })
    .from(s.absence).innerJoin(s.aar, eq(s.aar.id, s.absence.aarId)).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
    .leftJoin(s.member, eq(s.member.id, s.absence.byId))
    .where(and(eq(s.absence.memberId, memberId), eq(s.absence.status, 'unexcused')))
  return rows.map(r => ({
    id: -r.id,
    date: r.date,
    kind: 'FEHLEN' as const,
    text: `Unentschuldigt gefehlt: ${r.title}${r.roleLabel ? ` (${r.roleLabel})` : ''}${r.reason ? ` – ${r.reason}` : ''}${r.by ? ` · erfasst durch ${r.by}` : ''}`,
    operationId: r.operationId,
  }))
}

/** Darf die Matrix-Formulare sehen: eine Ebene, Zeus irgendeiner Mission oder Einsicht in Sanktionen */
export async function mayOpenMatrix(db: Db, v: SanctionViewer): Promise<boolean> {
  if (sanctionLevelOf(perms(v)) > 0 || perms(v).includes('person.sanctions')) return true
  return (await db.select({ id: s.missionZeus.missionId }).from(s.missionZeus).where(eq(s.missionZeus.memberId, v.id)).limit(1)).length > 0
}
