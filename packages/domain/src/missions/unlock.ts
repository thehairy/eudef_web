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
}

const RANK: Record<UnlockCode, number> = { 'X': 3, '1': 2, '2': 1, '-': 0, 'N': -1 }

/** Rangfolge der Stufen: X > 1st UP > 2nd UP > keine > verboten */
export function unlockRank(code: UnlockCode): number {
  return RANK[code] ?? 0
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
    if (!r.thenRoleIds.includes(roleId) || unlockRank(r.thenLevel) <= unlockRank(code)) continue
    if (ruleMet(ctx, r, next)) {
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

/** Ist die Bedingung einer Regel erfüllt? Rollen-Bedingung über die wirksame Stufe (auch über Ketten), Rang direkt. */
function ruleMet(ctx: UnlockContext, r: UnlockRule, seen: ReadonlySet<number>): boolean {
  const ranks = r.rankIds ?? []
  const rankOk = ranks.length ? ctx.rankId != null && ranks.includes(ctx.rankId) : null
  if (r.ifRoleId === null) return rankOk === true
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

/** Bedingungsteil einer Regel („Rolle A mindestens …“, „Rang …“, „Rolle A … und Rang …“) */
export function unlockConditionText(r: UnlockRule, roleName: (id: number) => string, rankName: (id: number) => string = () => 'Unbekannter Rang'): string {
  const ranks = r.rankIds ?? []
  const role = r.ifRoleId === null ? '' : `${roleName(r.ifRoleId)} ${conditionText(r.ifLevels)}`
  if (!ranks.length) return role || 'keine Bedingung'
  const rank = rankConditionText(ranks, rankName)
  if (!role) return rank
  return `${role} ${r.rankMode === 'or' ? 'oder' : 'und'} ${rank}`
}

/** Text einer bedingten Freigabe wie in 06.2 */
export function unlockRuleText(r: UnlockRule, roleName: (id: number) => string, rankName?: (id: number) => string): string {
  return `Wenn ${unlockConditionText(r, roleName, rankName)}, dann ${r.thenRoleIds.map(roleName).join(', ')} mindestens ${UNLOCK_LABELS[r.thenLevel]}`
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
