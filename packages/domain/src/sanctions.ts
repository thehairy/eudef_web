/**
 * Sanktionen (Demo `sancWindows`, `sancAt`, `offDecay`, `offStage`, `absAlerts`, `penText`, `offMsg`; 06.5).
 * Zwei Systeme: die Staffel bei unentschuldigtem Fehlen (Wartezeit, Rollensperre, Herabstufung) und die
 * Sanktionsmatrix für Vergehen (Stufen, Punkte, Strafen). Zeiten sind Millisekunden (UTC).
 */
import type { PermissionKey } from './permissions.ts'
import { SANCTION_LEVELS } from './permissions.ts'
import type { UnlockCode } from './missions/types.ts'

const DAY = 864e5

/* ------------------------------------------------------------------ Einstellungen */

export interface SanctionStage {
  /** Ab dem n-ten unentschuldigten Fehlen */
  n: number
  /** Wartezeit beim Slotten in Stunden */
  hours: number
  /** gilt für Tage */
  days: number
}

export type DownMode = 'step' | 'revoke'

/** Stufe bei wiederholtem Fehlen in derselben Rolle: ab dem n-ten Fehlen in der Rolle */
export interface RoleStage {
  n: number
  block: boolean
  blockDays: number
  down: boolean
  downDays: number
  downMode: DownMode
  scope: 'role' | 'area'
}

export interface SanctionRules {
  stages: SanctionStage[]
  /** Staffel für Fehlen im Slot (je Rolle); es gilt die höchste erreichte Stufe */
  roleStages: RoleStage[]
}

export const DEFAULT_SANCTION_RULES: SanctionRules = {
  stages: [{ n: 1, hours: 2, days: 30 }, { n: 2, hours: 12, days: 30 }, { n: 3, hours: 24, days: 30 }],
  roleStages: [{ n: 2, block: true, blockDays: 30, down: true, downDays: 30, downMode: 'step', scope: 'role' }],
}

export interface MatrixConfig {
  /** Punkte je Stufe 1–3 */
  points: [number, number, number]
  /** Warnung ab Punkten */
  limit: number
  /** alle n Tage 1 Punkt Abbau */
  decayDays: number
  /** nach n Tagen ohne gleiches Vergehen eine Stufe zurück */
  stageDays: number
  /** n× dieselbe Stufe → nächste Stufe */
  escalation: number
}

export const DEFAULT_MATRIX_CONFIG: MatrixConfig = { points: [1, 2, 3], limit: 5, decayDays: 365, stageDays: 365, escalation: 2 }

export type AlertEventType = 'main_event' | 'off_duty' | 'drill' | 'training'

export interface AbsenceAlertConfig {
  streak: number
  count: number
  months: number
  types: AlertEventType[]
}

export const DEFAULT_ABSENCE_ALERT: AbsenceAlertConfig = { streak: 3, count: 5, months: 6, types: ['main_event', 'off_duty'] }

const num = (v: unknown, d: number, min = 0, max = 100000) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d
}

/** Gespeicherte Einstellung lesen (fehlende Werte = Standard) */
function roleStageOf(v: unknown, n: number): RoleStage {
  const r = (v && typeof v === 'object' ? v : {}) as Partial<RoleStage>
  const d = DEFAULT_SANCTION_RULES.roleStages[0]!
  return {
    n: num(r.n, n, 1, 99),
    block: typeof r.block === 'boolean' ? r.block : d.block,
    blockDays: num(r.blockDays, d.blockDays, 0, 3650),
    down: typeof r.down === 'boolean' ? r.down : d.down,
    downDays: num(r.downDays, d.downDays, 0, 3650),
    downMode: r.downMode === 'revoke' ? 'revoke' : 'step',
    scope: r.scope === 'area' ? 'area' : 'role',
  }
}

/** Gespeicherte Einstellung lesen (fehlende Werte = Standard; alte Einzelregel `role` = eine Stufe ab dem 2. Fehlen) */
export function sanctionRulesOf(v: unknown): SanctionRules {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<SanctionRules> & { role?: unknown }
  const d = DEFAULT_SANCTION_RULES
  const stages = Array.isArray(o.stages)
    ? o.stages.map(x => ({ n: num(x?.n, 1, 1, 99), hours: num(x?.hours, 0, 0, 999), days: num(x?.days, 30, 0, 3650) }))
    : d.stages
  const roleStages = Array.isArray(o.roleStages)
    ? o.roleStages.map(x => roleStageOf(x, 2))
    : o.role && typeof o.role === 'object' ? [roleStageOf({ ...o.role, n: 2 }, 2)] : d.roleStages.map(x => ({ ...x }))
  return {
    stages: stages.sort((a, b) => a.n - b.n),
    roleStages: roleStages.sort((a, b) => a.n - b.n),
  }
}

export function matrixConfigOf(v: unknown): MatrixConfig {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<MatrixConfig>
  const d = DEFAULT_MATRIX_CONFIG
  const p = Array.isArray(o.points) ? o.points : d.points
  return {
    points: [num(p[0], 1, 0, 99), num(p[1], 2, 0, 99), num(p[2], 3, 0, 99)],
    limit: num(o.limit, d.limit, 1, 999),
    decayDays: num(o.decayDays, d.decayDays, 1, 3650),
    stageDays: num(o.stageDays, d.stageDays, 1, 3650),
    escalation: num(o.escalation, d.escalation, 1, 99),
  }
}

export function absenceAlertOf(v: unknown): AbsenceAlertConfig {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<AbsenceAlertConfig>
  const d = DEFAULT_ABSENCE_ALERT
  const all: AlertEventType[] = ['main_event', 'off_duty', 'drill', 'training']
  return {
    streak: num(o.streak, d.streak, 0, 99),
    count: num(o.count, d.count, 0, 99),
    months: num(o.months, d.months, 1, 60),
    types: Array.isArray(o.types) ? o.types.filter((t): t is AlertEventType => all.includes(t)) : d.types,
  }
}

/* ------------------------------------------------------------------ Staffel und Wirkungen (SA-01 bis SA-07, DO-27) */

export interface Duration {
  days?: number | null
  events?: number | null
}

/** Unentschuldigtes Fehlen; `roleId` null = ohne Slot (Manöver-Pflicht), zählt nur für die Wartezeit */
export interface UnexcusedAbsence {
  at: number
  title: string
  /** Datum zur Anzeige (TT.MM.JJJJ) */
  date: string
  roleId: number | null
  roleName: string
}

export interface ResetInput {
  id?: number
  at: number
  lift: boolean
  by?: string
}

export interface ManualSanctionInput {
  id: number
  at: number
  why: string
  revoked?: boolean
  wait?: { hours: number, days: number } | null
  block?: { roleIds: number[], days: number, label: string } | null
  down?: { roleIds: number[], days: number, mode: DownMode, label: string } | null
  ban?: Duration | null
  noup?: Duration | null
}

export type WindowKind = 'wait' | 'block' | 'down' | 'ban' | 'noup'

export interface SanctionWindow {
  kind: WindowKind
  /** Beginn und Ende (ms); Ende Infinity = bis genügend Events stattgefunden haben */
  s: number
  e: number
  src: string
  hours?: number
  roleIds?: number[]
  label?: string
  mode?: DownMode
  /** aus manueller Sanktion (bzw. Matrix) */
  manualId?: number
}

export interface SanctionState {
  list: SanctionWindow[]
  /** Unentschuldigte Fehlen seit dem letzten Zurücksetzen */
  count: number
  total: number
  /** Fehlen je Rolle seit dem letzten Zurücksetzen */
  roleCounts: Map<number, number>
}

/** Höchste Stufe mit n ≤ Anzahl */
function stageFor<T extends { n: number }>(list: readonly T[], n: number): T | null {
  let best: T | null = null
  for (const x of [...list].sort((a, b) => a.n - b.n)) if (x.n <= n) best = x
  return best
}

/** Stufe der Staffel zum n-ten Fehlen: die höchste Stufe mit n ≤ Anzahl */
export function sanctionStage(rules: SanctionRules, n: number): SanctionStage | null {
  return stageFor(rules.stages, n)
}

/** Stufe beim n-ten Fehlen in derselben Rolle (null = noch keine Stufe erreicht) */
export function roleSanctionStage(rules: SanctionRules, n: number): RoleStage | null {
  return stageFor(rules.roleStages, n)
}

/** Ab wie vielen Fehlen in einer Rolle die erste Stufe mit Wirkung greift (null = nie) */
export function firstRoleStageN(rules: SanctionRules): number | null {
  return rules.roleStages.filter(x => x.block || x.down).map(x => x.n).sort((a, b) => a - b)[0] ?? null
}

/** Ende einer Dauer: Tage oder die nächsten n Events (Beginn des n-ten + 1 Minute); ohne genug Events Infinity */
export function durationEnd(at: number, d: Duration | null | undefined, missionStarts: readonly number[]): number {
  if (!d) return at
  if (d.days) return at + d.days * DAY
  const n = d.events || 1
  const list = missionStarts.filter(t => t > at).sort((a, b) => a - b)
  return list.length >= n ? list[n - 1]! + 60000 : Infinity
}

const fmtDate = (ms: number) => {
  const d = new Date(ms)
  const p = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d)
  return p
}

/**
 * Alle Sanktionsfenster einer Person: aus unentschuldigtem Fehlen (Staffel + Rollenregel, je Abschnitt zwischen zwei
 * Zurücksetzungen) und aus Sanktionen mit Wirkung. Ein Zurücksetzen mit „aufheben“ beendet laufende Fenster.
 */
export function sanctionWindows(input: {
  absences: readonly UnexcusedAbsence[]
  resets: readonly ResetInput[]
  manual: readonly ManualSanctionInput[]
  rules: SanctionRules
  /** Rollen im Bereich einer Rolle (für Rollenregel „ganzer Bereich“) */
  areaRoles: (roleId: number) => { ids: number[], label: string }
  missionStarts: readonly number[]
}): SanctionState {
  const R = input.rules
  const resets = [...input.resets].sort((a, b) => a.at - b.at)
  const abs = [...input.absences].sort((a, b) => a.at - b.at)
  const seg = (ts: number) => resets.filter(r => r.at <= ts).length
  const endOf = (s0: number, e0: number) => {
    let e = e0
    for (const r of resets) if (r.lift && r.at > s0 && r.at < e) e = r.at
    return e
  }
  const out: SanctionWindow[] = []
  const cnt = new Map<number, number>()
  const rcnt = new Map<string, number>()
  for (const x of abs) {
    const k = seg(x.at)
    const n = (cnt.get(k) ?? 0) + 1
    cnt.set(k, n)
    const stg = sanctionStage(R, n)
    if (stg && stg.hours > 0) out.push({ kind: 'wait', hours: stg.hours, s: x.at, e: endOf(x.at, x.at + stg.days * DAY), src: `${n}× unentschuldigt (zuletzt ${x.title}, ${x.date})` })
    if (x.roleId == null) continue
    const kk = `${k}|${x.roleId}`
    const rn = (rcnt.get(kk) ?? 0) + 1
    rcnt.set(kk, rn)
    const rs = roleSanctionStage(R, rn)
    if (!rs || (!rs.block && !rs.down)) continue
    const area = rs.scope === 'area' ? input.areaRoles(x.roleId) : null
    const roleIds = area ? area.ids : [x.roleId]
    const label = area ? `Bereich ${area.label}` : x.roleName
    const why = `${rn}× unentschuldigt als ${x.roleName} (zuletzt ${x.title})`
    if (rs.block) out.push({ kind: 'block', roleIds, label, s: x.at, e: endOf(x.at, x.at + rs.blockDays * DAY), src: why })
    if (rs.down) out.push({ kind: 'down', mode: rs.downMode, roleIds, label, s: x.at, e: endOf(x.at, x.at + rs.downDays * DAY), src: why })
  }
  for (const m of input.manual) {
    if (m.revoked) continue
    const why = `Sanktion vom ${fmtDate(m.at)}: ${m.why}`
    const base = { src: why, manualId: m.id }
    if (m.wait) out.push({ kind: 'wait', hours: m.wait.hours, s: m.at, e: endOf(m.at, m.at + m.wait.days * DAY), ...base })
    if (m.block) out.push({ kind: 'block', roleIds: m.block.roleIds, label: m.block.label, s: m.at, e: endOf(m.at, m.at + m.block.days * DAY), ...base })
    if (m.ban) out.push({ kind: 'ban', s: m.at, e: endOf(m.at, durationEnd(m.at, m.ban, input.missionStarts)), ...base })
    if (m.noup) out.push({ kind: 'noup', s: m.at, e: endOf(m.at, durationEnd(m.at, m.noup, input.missionStarts)), ...base })
    if (m.down) out.push({ kind: 'down', mode: m.down.mode, roleIds: m.down.roleIds, label: m.down.label, s: m.at, e: endOf(m.at, m.at + m.down.days * DAY), ...base })
  }
  const cur = resets.length
  const roleCounts = new Map<number, number>()
  for (const [kk, n] of rcnt) {
    const [k, role] = kk.split('|')
    if (Number(k) === cur) roleCounts.set(Number(role), n)
  }
  return { list: out, count: cnt.get(cur) ?? 0, total: abs.length, roleCounts }
}

export interface SanctionAt {
  waitHours: number
  waitSrc: string
  block: Map<number, SanctionWindow>
  down: Map<number, SanctionWindow>
  ban: SanctionWindow | null
  noup: SanctionWindow | null
}

/** Wirkungen zu einem Zeitpunkt: höchste Wartezeit, Sperren, Herabstufung („ganz entziehen“ gewinnt) */
export function sanctionAt(list: readonly SanctionWindow[], t: number): SanctionAt {
  const r: SanctionAt = { waitHours: 0, waitSrc: '', block: new Map(), down: new Map(), ban: null, noup: null }
  for (const w of list) {
    if (!(w.s <= t && t < w.e)) continue
    if (w.kind === 'wait' && (w.hours ?? 0) > r.waitHours) {
      r.waitHours = w.hours ?? 0
      r.waitSrc = w.src
    }
    if (w.kind === 'ban') r.ban = w
    if (w.kind === 'noup') r.noup = w
    if (w.kind === 'block') for (const id of w.roleIds ?? []) r.block.set(id, w)
    if (w.kind === 'down') for (const id of w.roleIds ?? []) if (!r.down.has(id) || w.mode === 'revoke') r.down.set(id, w)
  }
  return r
}

/** Herabstufung: X → 1st UP → 2nd UP → keine; „ganz entziehen“ → keine */
export function downCode(code: UnlockCode, mode: DownMode): UnlockCode {
  if (code === 'N') return 'N'
  if (mode === 'revoke') return '-'
  return ({ X: '1', 1: '2', 2: '-' } as Record<string, UnlockCode>)[code] ?? code
}

/**
 * Freigabe mit Sanktionen zum Missionsbeginn (SR-26, SA-04, SA-05, SA-23):
 * Rollensperre = verboten, Herabstufung, Uptiering-Sperre macht 1st/2nd UP zu „nicht freigeschaltet“.
 */
export function sanctionedUnlock(code: UnlockCode, roleId: number, at: SanctionAt): UnlockCode {
  if (code === 'N') return code
  if (at.block.has(roleId)) return 'N'
  let c: UnlockCode = code
  const d = at.down.get(roleId)
  if (d) c = downCode(c, d.mode ?? 'step')
  if (at.noup && (c === '1' || c === '2')) c = '-'
  return c
}

/** Nächste Stufe der Staffel als Hinweis („Beim nächsten Fehlen: +12 h Wartezeit für 30 Tage“) */
export function nextStageText(rules: SanctionRules, count: number): string {
  const n = sanctionStage(rules, count + 1)
  return n && n.hours > 0 ? `Beim nächsten Fehlen: +${String(n.hours).replace('.', ',')} h Wartezeit für ${n.days} Tage` : 'Beim nächsten Fehlen: keine Wartezeit'
}

/** Wirkung einer Rollen-Stufe als Text („Rollensperre 30 Tage, Herabstufung um eine Stufe 30 Tage, ganzer Bereich“) */
export function roleStageEffectText(st: RoleStage): string {
  const ef: string[] = []
  if (st.block) ef.push(`Rollensperre ${st.blockDays} Tage`)
  if (st.down) ef.push(`${st.downMode === 'revoke' ? 'Freigabe entzogen' : 'Herabstufung um eine Stufe'} ${st.downDays} Tage`)
  if (!ef.length) return 'keine Wirkung'
  return `${ef.join(', ')}${st.scope === 'area' ? ' (ganzer Bereich)' : ''}`
}

/** Hinweis zur nächsten Stufe beim Fehlen im Slot: „Beim nächsten Fehlen in der Rolle: Rollensperre 30 Tage“ */
export function nextRoleStageText(rules: SanctionRules, count: number): string {
  const st = roleSanctionStage(rules, count + 1)
  return `Beim nächsten Fehlen in dieser Rolle: ${st ? roleStageEffectText(st) : 'keine Wirkung'}`
}

/* ------------------------------------------------------------------ Sanktionsmatrix (SA-09 bis SA-24) */

export interface OffenseRecordInput {
  id: number
  offenseId: number
  stage: number
  at: number
  revoked: boolean
}

export interface DecayResult {
  /** Verbleibende Punkte je Eintrag */
  remaining: Map<number, number>
  /** Zeitpunkt, zu dem ein Eintrag vollständig abgebaut wurde */
  goneAt: Map<number, number>
  total: number
  /** Nächster Abbau (ms), 0 = nichts offen */
  next: number
}

export function stagePoints(cfg: MatrixConfig, stage: number): number {
  return cfg.points[stage - 1] ?? 0
}

/**
 * Punkteabbau (SA-15): alle `decayDays` 1 Punkt, immer vom ältesten offenen Eintrag. Die Uhr läuft durchgehend ab
 * dem ältesten offenen Eintrag und startet neu, wenn nichts mehr offen war.
 */
export function offenseDecay(records: readonly OffenseRecordInput[], cfg: MatrixConfig, t: number): DecayResult {
  const Y = cfg.decayDays * DAY
  const R = records.filter(r => !r.revoked && r.at <= t).sort((a, b) => a.at - b.at || a.id - b.id)
  const out: DecayResult = { remaining: new Map(), goneAt: new Map(), total: 0, next: 0 }
  for (const r of R) out.remaining.set(r.id, stagePoints(cfg, r.stage))
  const q: OffenseRecordInput[] = []
  let i = 0
  let clock = 0
  const addUntil = (T: number) => {
    while (i < R.length && R[i]!.at <= T) {
      if ((out.remaining.get(R[i]!.id) ?? 0) > 0) q.push(R[i]!)
      i++
    }
  }
  for (let g = 0; g < 5000; g++) {
    if (!q.length) {
      if (i >= R.length) break
      clock = R[i]!.at
      addUntil(clock)
      if (!q.length) continue
    }
    const tick = clock + Y
    if (tick > t) {
      addUntil(t)
      break
    }
    addUntil(tick)
    const r0 = q[0]!
    const left = (out.remaining.get(r0.id) ?? 0) - 1
    out.remaining.set(r0.id, left)
    if (left <= 0) {
      out.goneAt.set(r0.id, tick)
      q.shift()
    }
    clock = tick
  }
  out.total = [...out.remaining.values()].reduce((a, b) => a + b, 0)
  out.next = q.length ? clock + Y : 0
  return out
}

/**
 * Vorgeschlagene Stufe für ein Vergehen (SA-16): je Vergehen; nach `stageDays` ohne gleiches Vergehen eine Stufe
 * zurück; `escalation`× dieselbe Stufe → nächste Stufe (höchstens 3).
 */
export function offenseStage(records: readonly OffenseRecordInput[], offenseId: number, cfg: MatrixConfig, at: number): number {
  const Y = cfg.stageDays * DAY
  const L = records.filter(r => !r.revoked && r.at <= at && r.offenseId === offenseId).sort((a, b) => a.at - b.at || a.id - b.id)
  let lvl = 0
  let k = 0
  let last = 0
  for (const r of L) {
    if (last) {
      const dr = Math.floor((r.at - last) / Y)
      if (dr > 0) {
        lvl = Math.max(0, lvl - dr)
        k = 0
      }
    }
    if (r.stage === lvl) k++
    else {
      lvl = r.stage
      k = 1
    }
    last = r.at
  }
  if (last) {
    const d2 = Math.floor((at - last) / Y)
    if (d2 > 0) {
      lvl = Math.max(0, lvl - d2)
      k = 0
    }
  }
  let s0 = Math.max(1, lvl)
  if (lvl >= 1 && k >= cfg.escalation) s0 = Math.min(3, lvl + 1)
  return s0
}

/** Ebene eines Mitglieds (SA-11, SA-12): höchste Ebene aus den Rechten; Zeus der Mission mindestens Zeus/Admin */
export function sanctionLevelOf(perms: readonly PermissionKey[], missionZeus = false): number {
  let lv = 0
  for (const l of SANCTION_LEVELS) if (perms.includes(l.permission) && l.level > lv) lv = l.level
  if (missionZeus && lv < 2) lv = 2
  return lv
}

/** Wirkung einer Strafe aus dem Katalog */
export type PenaltyEffect = 'none' | 'hE' | 'hA' | 'degrade' | 'ban' | 'noup' | 'expel' | 'rlock' | 'roles' | 'ingame' | 'credits'

export const PENALTY_EFFECTS: { key: PenaltyEffect, text: string }[] = [
  { key: 'none', text: 'nur Akteneintrag' },
  { key: 'hE', text: 'zieht Einsatzzeit ab' },
  { key: 'hA', text: 'zieht Ausbildungszeit ab' },
  { key: 'degrade', text: 'setzt einen niedrigeren Rang' },
  { key: 'ban', text: 'keine Anmeldung zu Missionen (Tage oder Events)' },
  { key: 'noup', text: 'Freigaben „ab 1st/2nd UP“ gelten als nicht freigeschaltet' },
  { key: 'expel', text: 'Entlassung' },
  { key: 'rlock', text: 'Rangsperre bis Datum' },
  { key: 'roles', text: 'sperrt einzelne Rollen' },
  { key: 'ingame', text: 'nur im Spiel (Zeus)' },
  /* Punkteshop: Strafe E10, darf ins Minus führen */
  { key: 'credits', text: 'zieht Credits ab' },
]

export function isPenaltyEffect(v: string): v is PenaltyEffect {
  return PENALTY_EFFECTS.some(p => p.key === v)
}

/** Verhängte Strafe mit Parametern */
export interface PenaltyParams {
  code: string
  hours?: number
  areaId?: number | null
  weeks?: number
  noEarly?: boolean
  days?: number
  events?: number
  roleIds?: number[]
  rankId?: number
  /** E10: abgezogene Credits */
  credits?: number
}

/** „E1 Abzug Eventzeit: 2 h Kern-Infanterie“ (Demo `penText`) */
export function penaltyText(p: PenaltyParams, names: { penalty: (code: string) => string, area: (id: number) => string, role: (id: number) => string, rank: (id: number) => string }): string {
  let t = `${p.code} ${names.penalty(p.code)}`
  if (p.hours != null) t += `: ${String(Math.round(p.hours * 100) / 100).replace('.', ',')} h${p.areaId != null ? ` ${names.area(p.areaId)}` : ''}`
  if (p.weeks) t += `: ${p.weeks} Wochen`
  if (p.noEarly) t += ', keine vorzeitige Beförderung bis zur nächsten Beförderung'
  if (p.days) t += `: ${p.days} Tage`
  if (p.events) t += `: ${p.events} ${p.events === 1 ? 'Event' : 'Events'}`
  if (p.roleIds?.length) t += ` (${p.roleIds.map(names.role).join(', ')})`
  if (p.rankId != null) t += ` → ${names.rank(p.rankId)}`
  if (p.credits) t += `: ${p.credits} Credits`
  return t
}

/** Mitteilung an die Person zum Kopieren (Demo `offMsg`, SA-17) */
export function offenseMessage(input: {
  name: string
  offense: string
  stage: number
  missionTitle?: string | null
  reason?: string
  /** Strafen als Text, ohne VW */
  penalties: string[]
  onlyWarning: boolean
  by: { callsign: string, rank?: string | null, post?: string | null }
}): string {
  const p = input.penalties
  return `Hallo ${input.name},\n\nhiermit möchte ich dir mitteilen, dass du ${input.onlyWarning || !p.length ? 'eine Verwarnung' : 'eine Sanktion'} erhalten hast.\n`
    + `Vergehen: ${input.offense} (Stufe ${input.stage})${input.missionTitle ? ` – ${input.missionTitle}` : ''}.${input.reason ? `\n${input.reason}` : ''}\n\n`
    + `${p.length ? `Konkret: ${p.join('; ')}.` : 'Eine direkte Sanktion (außer dieser Verwarnung) ist nicht vorgesehen.'}\n\nBei Rückfragen stehe ich dir zur Verfügung.\n\nHorrido – Joho!\n\n`
    + `${input.by.rank ? `${input.by.rank} ` : ''}${input.by.callsign}${input.by.post ? ` – *${input.by.post} EuDef*` : ''}`
}

/** Automatische Strafe aus der Matrix: Stundenabzug als Vielfaches der Eventzeit (SA-21), Wochen, Tage */
export interface AutoPenalty {
  code: string
  frac?: number
  weeks?: number
  days?: number
  /** E10: fester Abzug */
  credits?: number
}

export function autoPenaltyParams(auto: readonly AutoPenalty[], input: { durationHours: number, trainingAreaId: number | null, mainAreaId: number }): PenaltyParams[] {
  return auto.map((q) => {
    const p: PenaltyParams = { code: q.code }
    if (q.frac != null) {
      p.hours = Math.round(input.durationHours * q.frac * 100) / 100
      p.areaId = q.code === 'E2' ? (input.trainingAreaId ?? input.mainAreaId) : input.mainAreaId
    }
    if (q.weeks) p.weeks = q.weeks
    if (q.days) p.days = q.days
    if (q.credits) p.credits = q.credits
    return p
  })
}

/* ------------------------------------------------------------------ Hinweis wiederholtes Fehlen (AA-21, AA-22) */

export interface AlertEvent {
  operationId: number
  at: number
  title: string
  date: string
  type: AlertEventType
  /** teilgenommen oder Fehlen */
  state: 'present' | 'unexcused' | 'excused' | 'open'
}

export interface AbsenceAlert {
  msgs: string[]
  signature: string
  last: string
}

/** Hinweis bei wiederholtem unentschuldigtem Fehlen: n× in Folge oder n× in m Monaten; null = kein Hinweis */
export function absenceAlert(name: string, events: readonly AlertEvent[], cfg: AbsenceAlertConfig, now: number): AbsenceAlert | null {
  const from = new Date(now)
  from.setUTCMonth(from.getUTCMonth() - cfg.months)
  const tl = events.filter(e => cfg.types.includes(e.type)).sort((a, b) => a.at - b.at)
  const isU = (e: AlertEvent) => e.state === 'unexcused'
  let streak = 0
  for (let j = tl.length - 1; j >= 0 && isU(tl[j]!); j--) streak++
  const recent = tl.filter(e => isU(e) && e.at >= from.getTime())
  const msgs: string[] = []
  if (cfg.streak > 0 && streak >= cfg.streak) msgs.push(`${name} hat an ${streak} ${streak === 1 ? 'Event' : 'Events'} in Folge unentschuldigt gefehlt – prüfe die Sanktionen.`)
  if (cfg.count > 0 && recent.length >= cfg.count) msgs.push(`${name} hat an ${recent.length} ${recent.length === 1 ? 'Event' : 'Events'} in den letzten ${cfg.months} Monaten unentschuldigt gefehlt – prüfe die Sanktionen.`)
  if (!msgs.length) return null
  const lastU = tl.filter(isU).pop()
  return { msgs, signature: `${lastU?.operationId ?? ''}|${streak}|${recent.length}`, last: lastU ? `${lastU.title} (${lastU.date})` : '' }
}
