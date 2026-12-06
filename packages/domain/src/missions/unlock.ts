import type { UnlockCode } from './types.ts'

/**
 * Bedingte Freigabe: Hat Rolle `ifRoleId` eine der Stufen `ifLevels`, dann Rollen `thenRoleIds` mindestens `thenLevel`.
 * „Mindestens 1st UP“ aus der Demo ist `['X', '1']` (siehe `levelsAtLeast`).
 */
export interface UnlockRule {
  id: number
  ifRoleId: number
  ifLevels: readonly UnlockCode[]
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
    if (!r.thenRoleIds.includes(roleId) || next.has(r.ifRoleId)) continue
    const cond = deriveUnlock(ctx, r.ifRoleId, next).code
    if (r.ifLevels.includes(cond) && unlockRank(r.thenLevel) > unlockRank(code)) {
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

/** Text einer bedingten Freigabe wie in 06.2 */
export function unlockRuleText(r: UnlockRule, roleName: (id: number) => string): string {
  return `Wenn ${roleName(r.ifRoleId)} ${conditionText(r.ifLevels)}, dann ${r.thenRoleIds.map(roleName).join(', ')} mindestens ${UNLOCK_LABELS[r.thenLevel]}`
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
