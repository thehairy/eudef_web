import type { UnlockCode } from './types.ts'

/** Verknüpfung von Rollen- und Rang-Bedingung, wenn eine Regel beide hat */
export type RankMode = 'and' | 'or'

/**
 * Bedingte Freigabe: Hat Rolle `ifRoleId` eine der Stufen `ifLevels` (und/oder hat das Mitglied einen der Ränge
 * `rankIds`), dann Rollen `thenRoleIds` mindestens `thenLevel`.
 * „Mindestens 1st UP“ aus der Demo ist `['X', '1']` (siehe `levelsAtLeast`).
 * Ohne Bedingungsrolle (`ifRoleId` null) zählt nur der Rang; ohne Ränge nur die Rolle. Eine Regel ganz ohne Bedingung
 * greift nie (z. B. wenn alle ihre Ränge gelöscht wurden).
 */
export interface UnlockRule {
  id: number
  ifRoleId: number | null
  ifLevels: readonly UnlockCode[]
  /** Mitglied braucht einen dieser Ränge (leer = keine Rang-Bedingung) */
  rankIds?: readonly number[]
  /** Rolle UND Rang bzw. Rolle ODER Rang; nur wirksam, wenn beides gesetzt ist */
  rankMode?: RankMode
  thenRoleIds: number[]
  thenLevel: UnlockCode
  /**
   * Ausbildungscenter: zusätzliche Bedingungen (Stunden, Meilensteine), verknüpft per UND bzw. ODER (`or` an einer
   * Bedingung = ODER zur vorigen; UND bindet stärker), zusätzlich zur Rollen-/Rang-Bedingung (UND), falls gesetzt. Regeln mit solchen Bedingungen werden nicht live berechnet: Sind sie einmal
   * erfüllt, trägt das Portal die Freigabe als eigene Freigabe ein, und sie bleibt (siehe `pendingGrants`).
   */
  conditions?: readonly RuleCondition[]
  /**
   * Nur bei Regeln mit Ausbildungscenter-Bedingungen (BUG-27): `true` = „Regel“, live berechnet wie eine Rolle/Rang-Regel
   * (gilt nur, solange die Bedingungen erfüllt sind; braucht `UnlockContext.progress`). Sonst „Fest“: einmalig vergeben.
   */
  live?: boolean
}

/** Art einer Bedingung aus dem Ausbildungscenter */
export type RuleConditionKind
  /** Gutgeschriebene Einsatzstunden in genau dieser Rolle */
  = | { kind: 'roleHours', roleId: number, hours: number }
  /** Einsatz- oder Ausbildungszeit im Stundenkonto eines Bereichs */
    | { kind: 'areaHours', areaId: number, type: 'operation' | 'training', hours: number }
  /** Meilenstein erreicht (im Profil abgehakt) */
    | { kind: 'milestone', milestoneId: number }
  /** Anzahl Einsätze in genau dieser Rolle (gutgeschriebene Teilnahmen) */
    | { kind: 'roleEvents', roleId: number, count: number }
  /** Anzahl Einsätze in Rollen dieses Bereichs (gutgeschriebene Teilnahmen, ohne Weitergaben) */
    | { kind: 'areaEvents', areaId: number, count: number }
  /** Skill oder Abzeichen im Skilltree (LMS) abgeschlossen, ohne Meilenstein dazwischen (WUN-52); `name` = Name im LMS */
    | { kind: 'lms', projectId: string, item: 'skill' | 'badge', ref: string, name: string }
  /**
   * Wirksame Freigabe einer anderen Rolle hat eine dieser Stufen (BUG-27): X, 1st, 2nd oder „Ohne“ (`-`, zählt auch für
   * Verboten). Wird live über `deriveUnlock` geprüft, auch über Ketten. Darf auch die eigene Zielrolle abfragen
   * („Vorstufe“, BUG-27): dann und im Kreis zählt deren gespeicherte Stufe ohne Regeln.
   */
    | { kind: 'roleUnlock', roleId: number, levels: UnlockCode[] }

/** Zusätzliche Bedingung einer Regel aus dem Ausbildungscenter; `or` = mit der vorigen per ODER verknüpft */
export type RuleCondition = RuleConditionKind & { or?: boolean }

/**
 * Bedingungen in UND-Gruppen, die untereinander per ODER verknüpft sind (UND bindet stärker):
 * A und B oder C → [[A, B], [C]]. Das `or` der ersten Bedingung zählt nicht.
 */
export function conditionGroups<T extends { or?: boolean }>(list: readonly T[]): T[][] {
  const out: T[][] = []
  for (const [i, c] of list.entries()) {
    if (i === 0 || c.or) out.push([c])
    else out.at(-1)!.push(c)
  }
  return out
}

/**
 * Bedingung von Position `from` nach `to` verschieben (neue Liste). Die Verknüpfungen UND/ODER bleiben an ihrer
 * Position stehen, nur die Bedingungen wandern: aus „A UND B ODER C“ wird beim Tausch von B und C „A UND C ODER B“.
 */
export function moveCondition<T extends { or?: boolean }>(list: readonly T[], from: number, to: number): T[] {
  const n = list.length
  if (from < 0 || from >= n || to < 0 || to >= n || from === to) return [...list]
  const joins = list.map(c => !!c.or)
  const items = list.map(c => ({ ...c }))
  const [moved] = items.splice(from, 1)
  items.splice(to, 0, moved!)
  for (const [i, c] of items.entries()) {
    if (i > 0 && joins[i]) c.or = true
    else delete c.or
  }
  return items
}

/** Regel mit Bedingungen aus dem Ausbildungscenter */
export const isTrainingRule = (r: UnlockRule) => (r.conditions?.length ?? 0) > 0

/** Ausbildungsregel „Fest“: wird einmalig vergeben statt live berechnet */
export const isGrantRule = (r: UnlockRule) => isTrainingRule(r) && !r.live

/** Ausbildungsregel „Regel“: live berechnet, braucht den Ausbildungsstand (`UnlockContext.progress`) */
export const isLiveTrainingRule = (r: UnlockRule) => isTrainingRule(r) && !!r.live

const RANK: Record<UnlockCode, number> = { 'X': 3, '1': 2, '2': 1, '-': 0, 'N': -1 }

/** Rangfolge der Stufen: X > 1st UP > 2nd UP > keine > verboten */
export function unlockRank(code: UnlockCode): number {
  return RANK[code] ?? 0
}

/**
 * Freigabe auf eine Höchststufe begrenzen (BUG-26, „Rolle höchstens …“): Stufen über `cap` fallen auf `cap`, gleiche
 * und niedrigere bleiben. Verboten („✕“, auch „nicht existent“ aus dem Import) bleibt verboten, außer
 * `overrideBans` – dann gilt auch dort `cap`. Rangfolge wie `unlockRank`: Frei > 1st UP > 2nd UP > keine.
 */
export function capUnlock(level: UnlockCode, cap: Exclude<UnlockCode, 'N'>, overrideBans = false): UnlockCode {
  if (level === 'N') return overrideBans ? cap : 'N'
  return unlockRank(level) > unlockRank(cap) ? cap : level
}

const ORDER: UnlockCode[] = ['X', '1', '2']

/** Stufen ab einer Mindeststufe: mindestens 1st UP → X, 1st UP */
export function levelsAtLeast(min: UnlockCode): UnlockCode[] {
  return ORDER.filter(c => unlockRank(c) >= unlockRank(min))
}

/** Stufenliste aus der DB („X,2“) bzw. für die DB; unbekannte Codes fallen weg */
export function parseLevels(value: string): UnlockCode[] {
  return value.split(',').map(x => x.trim()).filter((x): x is UnlockCode => x in RANK)
}

export function formatLevels(levels: readonly UnlockCode[]): string {
  return [...new Set(levels)].sort((a, b) => unlockRank(b) - unlockRank(a)).join(',')
}

export const UNLOCK_LABELS: Record<UnlockCode, string> = {
  'X': 'Freigeschaltet',
  '1': 'Fest ab 1st UP',
  '2': 'Fest ab 2nd UP',
  'N': 'Verboten',
  '-': 'Nicht freigeschaltet',
}

/** Kurzform am Slot („DU: 1st UP“) */
export const UNLOCK_SHORT: Record<UnlockCode, string> = {
  'X': 'frei',
  '1': '1st UP',
  '2': '2nd UP',
  'N': 'verboten',
  '-': 'keine Freigabe',
}

export interface UnlockContext {
  /** Eigene Freigaben des Mitglieds je Rolle (Tabelle unlock). NE ist dort schon als N gespeichert. */
  own: ReadonlyMap<number, UnlockCode>
  /** Rollen mit Grundfreigabe (Einsteigerslots): ohne eigene Freigabe wie X */
  baseRoleIds: ReadonlySet<number>
  /**
   * Für alle gesperrte Rollen: ohne eigene Freigabe verboten. Grundfreigabe und bedingte Freigaben öffnen sie nicht;
   * nur eine eigene Stufe (X/1st/2nd) gilt als Ausnahme und wird dann ganz normal weitergerechnet.
   */
  lockedRoleIds?: ReadonlySet<number>
  rules: readonly UnlockRule[]
  /** Aktueller Rang des Mitglieds (für Regeln mit Rang-Bedingung); fehlt er, greift keine Rang-Bedingung */
  rankId?: number | null
  /**
   * Ausbildungsstand des Mitglieds für live berechnete Ausbildungsregeln („Regel“, BUG-27). Fehlt er, greifen solche
   * Regeln nicht: wer Freigaben berechnet und solche Regeln hat, muss ihn mitgeben.
   */
  progress?: TrainingProgress
  /** Sanktionen zum Missionsbeginn (Rollensperre, Herabstufung, Uptiering-Sperre), wirken auch auf Bedingungsrollen */
  adjust?: (roleId: number, code: UnlockCode) => UnlockCode
}

/** Freigabe ohne bedingte Freigaben */
export function rawUnlock(ctx: UnlockContext, roleId: number): UnlockCode {
  const own = ctx.own.get(roleId)
  if (own) return own
  if (ctx.lockedRoleIds?.has(roleId)) return 'N'
  return ctx.baseRoleIds.has(roleId) ? 'X' : '-'
}

/**
 * Wirksame Freigabe inkl. bedingter Freigaben (live berechnet, auch über Ketten).
 * „Verboten“ bleibt verboten, auch wenn eine Regel greifen würde – das gilt auch für eine für alle gesperrte Rolle ohne
 * eigene Freigabe. `rule` = die Regel, die die Stufe angehoben hat.
 */
export function deriveUnlock(ctx: UnlockContext, roleId: number, seen: ReadonlySet<number> = new Set()): { code: UnlockCode, rule: UnlockRule | null } {
  let code = rawUnlock(ctx, roleId)
  if (code === 'N') return { code, rule: null }
  let rule: UnlockRule | null = null
  const next = new Set(seen).add(roleId)
  for (const r of ctx.rules) {
    if (isGrantRule(r) || !r.thenRoleIds.includes(roleId) || unlockRank(r.thenLevel) <= unlockRank(code)) continue
    const met = isLiveTrainingRule(r) ? !!ctx.progress && grantRuleMet(ctx, r, ctx.progress, next) : ruleMet(ctx, r, next)
    if (met) {
      code = r.thenLevel
      rule = r
    }
  }
  if (ctx.adjust) {
    const adj = ctx.adjust(roleId, code)
    if (adj !== code) return { code: adj, rule: null }
  }
  return { code, rule }
}

/**
 * Ist die Rollen-/Rang-Bedingung einer Regel erfüllt? Rollen-Bedingung über die wirksame Stufe (auch über Ketten), Rang
 * direkt. Hat die Regel weder Rolle noch Rang, gilt das als erfüllt nur bei einer Regel mit Ausbildungscenter-Bedingungen.
 */
function ruleMet(ctx: UnlockContext, r: UnlockRule, seen: ReadonlySet<number>): boolean {
  const ranks = r.rankIds ?? []
  const rankOk = ranks.length ? ctx.rankId != null && ranks.includes(ctx.rankId) : null
  if (r.ifRoleId === null) return rankOk ?? isTrainingRule(r)
  if (rankOk !== null) {
    if (r.rankMode === 'or' && rankOk) return true
    if (r.rankMode !== 'or' && !rankOk) return false
  }
  // Kreis (Bedingungsrolle wird gerade selbst berechnet) → Rollen-Bedingung gilt als nicht erfüllt
  if (seen.has(r.ifRoleId)) return false
  return r.ifLevels.includes(deriveUnlock(ctx, r.ifRoleId, seen).code)
}

/** Rang-Teil eines Regeltexts: „Rang Feldwebel“, „Rang Feldwebel oder Oberfeldwebel“ */
export function rankConditionText(rankIds: readonly number[], rankName: (id: number) => string): string {
  return `Rang ${rankIds.map(rankName).join(' oder ')}`
}

/** Namen für Regeltexte */
export interface RuleLabels {
  role: (id: number) => string
  rank?: (id: number) => string
  area?: (id: number) => string
  milestone?: (id: number) => string
}

const fmtH = (h: number) => `${String(Math.round(h * 100) / 100).replace('.', ',')} h`

/** Text einer Ausbildungscenter-Bedingung: „mind. 20 h als Schütze“, „mind. 6 h Ausbildungszeit in San“ */
export function ruleConditionText(c: RuleCondition, labels: RuleLabels): string {
  if (c.kind === 'roleHours') return `mind. ${fmtH(c.hours)} als ${labels.role(c.roleId)}`
  if (c.kind === 'areaHours') return `mind. ${fmtH(c.hours)} ${c.type === 'training' ? 'Ausbildungszeit' : 'Einsatzzeit'} in ${labels.area?.(c.areaId) ?? 'Unbekannter Bereich'}`
  if (c.kind === 'roleEvents') return `mind. ${c.count} ${c.count === 1 ? 'Einsatz' : 'Einsätze'} als ${labels.role(c.roleId)}`
  if (c.kind === 'areaEvents') return `mind. ${c.count} ${c.count === 1 ? 'Einsatz' : 'Einsätze'} in ${labels.area?.(c.areaId) ?? 'Unbekannter Bereich'}`
  if (c.kind === 'lms') return `Skilltree-${c.item === 'badge' ? 'Abzeichen' : 'Skill'} „${c.name || c.ref}“`
  if (c.kind === 'roleUnlock') return `${labels.role(c.roleId)} ${roleUnlockLevelsText(c.levels)}`
  return `Meilenstein „${labels.milestone?.(c.milestoneId) ?? 'Unbekannter Meilenstein'}“`
}

/** Bedingungsteil einer Regel („Rolle A mindestens …“, „Rang …“, „Rolle A … und Rang …“, „… und mind. 20 h als …“) */
export function unlockConditionText(r: UnlockRule, roleName: ((id: number) => string) | RuleLabels, rankName: (id: number) => string = () => 'Unbekannter Rang'): string {
  const labels: RuleLabels = typeof roleName === 'function' ? { role: roleName, rank: rankName } : roleName
  const rn = labels.rank ?? rankName
  const ranks = r.rankIds ?? []
  const role = r.ifRoleId === null ? '' : `${labels.role(r.ifRoleId)} ${conditionText(r.ifLevels)}`
  const rank = ranks.length ? rankConditionText(ranks, rn) : ''
  const head = role && rank ? `${role} ${r.rankMode === 'or' ? 'oder' : 'und'} ${rank}` : role || rank
  const extra = ruleConditionsText(r.conditions ?? [], labels)
  // Bei Rolle ODER Rang zusammen mit weiteren Bedingungen klammern, damit das UND eindeutig ist
  const first = head && role && rank && r.rankMode === 'or' && extra ? `(${head})` : head
  const groups = conditionGroups(r.conditions ?? []).length
  const rest = first && groups > 1 ? `(${extra})` : extra
  const parts = [first, rest].filter(Boolean)
  return parts.length ? parts.join(' und ') : 'keine Bedingung'
}

/** Ausbildungscenter-Bedingungen als Text: „A und B oder C“ wird „(A und B) oder C“ */
export function ruleConditionsText(list: readonly RuleCondition[], labels: RuleLabels): string {
  const groups = conditionGroups(list).map(g => g.map(c => ruleConditionText(c, labels)).join(' und '))
  if (groups.length < 2) return groups[0] ?? ''
  return conditionGroups(list).map((g, i) => (g.length > 1 ? `(${groups[i]})` : groups[i])).join(' oder ')
}

/** Text einer bedingten Freigabe wie in 06.2 */
export function unlockRuleText(r: UnlockRule, roleName: ((id: number) => string) | RuleLabels, rankName?: (id: number) => string): string {
  const labels: RuleLabels = typeof roleName === 'function' ? { role: roleName, rank: rankName } : roleName
  return `Wenn ${unlockConditionText(r, labels)}, dann ${r.thenRoleIds.map(labels.role).join(', ')} mindestens ${UNLOCK_LABELS[r.thenLevel]}`
}

/* ------------------------------------------------------------------ Ausbildungscenter: einmalige Vergabe */

/** Stand eines Mitglieds für die Ausbildungscenter-Bedingungen */
export interface TrainingProgress {
  /** Gutgeschriebene Einsatzstunden je Rolle (ohne zurückgehaltene) */
  roleHours: ReadonlyMap<number, number>
  /** Stundenkonto je Bereich */
  areas: ReadonlyMap<number, { operation: number, training: number }>
  /** Erreichte Meilensteine */
  milestones: ReadonlySet<number>
  /** Gutgeschriebene Einsätze je Rolle (fehlt = 0) */
  roleEvents?: ReadonlyMap<number, number>
  /** Gutgeschriebene Einsätze je Bereich der Rolle (fehlt = 0) */
  areaEvents?: ReadonlyMap<number, number>
  /** Im Skilltree erreichte Skills/Abzeichen, Schlüssel `lmsKey` (fehlt = keine) */
  lms?: ReadonlySet<string>
}

/** Schlüssel eines Skills/Abzeichens im Skilltree für `TrainingProgress.lms` */
export const lmsKey = (projectId: string, item: 'skill' | 'badge', ref: string) => `${projectId}|${item}|${ref}`

/** Stufen der Bedingung „Rolle hat Freigabe“ in Auswahl-Reihenfolge, mit Kurznamen */
export const ROLE_UNLOCK_LEVELS: readonly { code: UnlockCode, label: string }[] = [
  { code: 'X', label: 'Frei' },
  { code: '1', label: '1st UP' },
  { code: '2', label: '2nd UP' },
  { code: '-', label: 'Ohne' },
]

/** „hat Freigabe Frei oder 1st UP“, „hat keine Freigabe“, „hat Freigabe 2nd UP oder keine“ */
export function roleUnlockLevelsText(levels: readonly UnlockCode[]): string {
  const list = ROLE_UNLOCK_LEVELS.filter(l => l.code !== '-' && levels.includes(l.code)).map(l => l.label)
  const none = levels.includes('-')
  if (!list.length) return 'hat keine Freigabe'
  return `hat Freigabe ${list.join(' oder ')}${none ? ' oder keine' : ''}`
}

/**
 * Stand einer Bedingung: erreicht / benötigt (Meilenstein: 0 oder 1 von 1). „Rolle hat Freigabe“ braucht die
 * Freigaben und steht hier immer auf nicht erfüllt: dafür `ruleConditionMet`.
 */
export function conditionProgress(c: RuleCondition, p: TrainingProgress): { have: number, need: number, met: boolean } {
  if (c.kind === 'roleUnlock') return { have: 0, need: 1, met: false }
  if (c.kind === 'milestone' || c.kind === 'lms') {
    const ok = c.kind === 'milestone' ? p.milestones.has(c.milestoneId) : !!p.lms?.has(lmsKey(c.projectId, c.item, c.ref))
    return { have: ok ? 1 : 0, need: 1, met: ok }
  }
  if (c.kind === 'roleEvents' || c.kind === 'areaEvents') {
    const have = (c.kind === 'roleEvents' ? p.roleEvents?.get(c.roleId) : p.areaEvents?.get(c.areaId)) ?? 0
    return { have, need: c.count, met: have >= c.count }
  }
  const have = c.kind === 'roleHours' ? (p.roleHours.get(c.roleId) ?? 0) : (p.areas.get(c.areaId)?.[c.type] ?? 0)
  const r = Math.round(have * 100) / 100
  return { have: r, need: c.hours, met: r + 1e-9 >= c.hours }
}

/** Rollen-/Rang-Teil einer Regel erfüllt? (ohne Rolle und Rang bei Ausbildungscenter-Regeln immer) */
export function ruleBaseMet(ctx: UnlockContext, r: UnlockRule): boolean {
  return ruleMet(ctx, r, new Set())
}

/** Stufen, die „Ohne“ (`-`) bei der Bedingung „Rolle hat Freigabe“ mit abdeckt: auch Verboten */
export function roleUnlockMatches(levels: readonly UnlockCode[], code: UnlockCode): boolean {
  return levels.includes(code) || (code === 'N' && levels.includes('-'))
}

/**
 * Ist eine einzelne Bedingung erfüllt? „Rolle hat Freigabe“ über die wirksame Stufe der Rolle (live, auch über Ketten;
 * Kreis = nicht erfüllt), alle anderen über den Stand `p`.
 */
export function ruleConditionMet(ctx: UnlockContext, c: RuleCondition, p: TrainingProgress, seen: ReadonlySet<number> = new Set()): boolean {
  if (c.kind === 'roleUnlock') {
    // Rolle wird gerade selbst berechnet (eigene Zielrolle = „Vorstufe“, oder Kreis): zählt ihre gespeicherte Stufe
    // (eigene Freigabe bzw. Grundfreigabe) ohne Regeln – so bleibt es endlich
    const code = seen.has(c.roleId) ? rawUnlock(ctx, c.roleId) : deriveUnlock(ctx, c.roleId, seen).code
    return roleUnlockMatches(c.levels, code)
  }
  return conditionProgress(c, p).met
}

/** Ist eine Regel mit Ausbildungscenter-Bedingungen erfüllt (Rolle/Rang live, dazu alle Bedingungen)? */
export function grantRuleMet(ctx: UnlockContext, r: UnlockRule, p: TrainingProgress, seen: ReadonlySet<number> = new Set()): boolean {
  if (!isTrainingRule(r)) return false
  if (!ruleMet(ctx, r, seen)) return false
  const groups = conditionGroups(r.conditions ?? [])
  return groups.some(g => g.every(c => ruleConditionMet(ctx, c, p, seen)))
}

/**
 * Freigaben, die das Portal jetzt einmalig eintragen muss: je Zielrolle die höchste Stufe aus erfüllten Regeln mit
 * Ausbildungscenter-Bedingungen. Nichts, wenn die Rolle verboten oder für alle gesperrt ist (ohne eigene Ausnahme),
 * wenn eigene Freigabe oder Grundfreigabe schon mindestens so hoch sind oder wenn das Portal die Stufe schon einmal
 * vergeben hat (`granted`; so bleibt eine später von Hand gesenkte Freigabe gesenkt).
 */
export function pendingGrants(ctx: UnlockContext, p: TrainingProgress, granted: ReadonlyMap<number, UnlockCode>): { roleId: number, level: UnlockCode, rule: UnlockRule }[] {
  const out = new Map<number, { roleId: number, level: UnlockCode, rule: UnlockRule }>()
  for (const r of ctx.rules) {
    if (!isGrantRule(r) || !grantRuleMet(ctx, r, p)) continue
    for (const roleId of r.thenRoleIds) {
      const raw = rawUnlock(ctx, roleId)
      if (raw === 'N') continue
      const need = unlockRank(r.thenLevel)
      if (unlockRank(raw) >= need) continue
      if (unlockRank(granted.get(roleId) ?? '-') >= need) continue
      const prev = out.get(roleId)
      if (!prev || unlockRank(prev.level) < need) out.set(roleId, { roleId, level: r.thenLevel, rule: r })
    }
  }
  return [...out.values()]
}

/** „mindestens Fest ab 1st UP“, wenn die Liste eine Mindeststufe ist, sonst die Stufen einzeln */
function conditionText(levels: readonly UnlockCode[]): string {
  const set = formatLevels(levels)
  const min = ORDER.find(c => formatLevels(levelsAtLeast(c)) === set)
  if (min) return `mindestens ${UNLOCK_LABELS[min]}`
  const any = levels.includes('N') && ORDER.every(c => levels.includes(c))
  if (any) return 'irgendeinen Eintrag (auch Verboten)'
  return levels.map(c => UNLOCK_LABELS[c]).join(' oder ')
}
