import type { UnlockCode } from './types.ts'

/** Bedingte Freigabe: Wenn Rolle `ifRoleId` mindestens `minLevel`, dann Rollen `thenRoleIds` mindestens `thenLevel`. */
export interface UnlockRule {
  id: number
  ifRoleId: number
  minLevel: UnlockCode
  thenRoleIds: number[]
  thenLevel: UnlockCode
}

const RANK: Record<UnlockCode, number> = { 'X': 3, '1': 2, '2': 1, '-': 0, 'N': -1 }

/** Rangfolge der Stufen: X > 1st UP > 2nd UP > keine > verboten */
export function unlockRank(code: UnlockCode): number {
  return RANK[code] ?? 0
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
  rules: readonly UnlockRule[]
}

/** Freigabe ohne bedingte Freigaben */
export function rawUnlock(ctx: UnlockContext, roleId: number): UnlockCode {
  const own = ctx.own.get(roleId)
  if (own) return own
  return ctx.baseRoleIds.has(roleId) ? 'X' : '-'
}

/**
 * Wirksame Freigabe inkl. bedingter Freigaben (live berechnet, auch über Ketten).
 * „Verboten“ bleibt verboten, auch wenn eine Regel greifen würde. `rule` = die Regel, die die Stufe angehoben hat.
 */
export function deriveUnlock(ctx: UnlockContext, roleId: number, seen: ReadonlySet<number> = new Set()): { code: UnlockCode, rule: UnlockRule | null } {
  let code = rawUnlock(ctx, roleId)
  if (code === 'N') return { code, rule: null }
  let rule: UnlockRule | null = null
  const next = new Set(seen).add(roleId)
  for (const r of ctx.rules) {
    if (!r.thenRoleIds.includes(roleId) || next.has(r.ifRoleId)) continue
    const cond = deriveUnlock(ctx, r.ifRoleId, next).code
    if (unlockRank(cond) >= unlockRank(r.minLevel) && unlockRank(r.thenLevel) > unlockRank(code)) {
      code = r.thenLevel
      rule = r
    }
  }
  return { code, rule }
}

/** Text einer bedingten Freigabe wie in 06.2 */
export function unlockRuleText(r: UnlockRule, roleName: (id: number) => string): string {
  return `Wenn ${roleName(r.ifRoleId)} mindestens ${UNLOCK_LABELS[r.minLevel]}, dann ${r.thenRoleIds.map(roleName).join(', ')} mindestens ${UNLOCK_LABELS[r.thenLevel]}`
}
