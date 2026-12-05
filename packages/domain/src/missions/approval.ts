import { checkLimits, type SlotLimit } from './limits.ts'
import { type GroupDef, groupShortName } from './types.ts'

/*
 * Genehmigung (ME-13 bis ME-18): genehmigungspflichtig ist eine Slotliste nur bei
 * (1) echtem Verstoß gegen Begrenzungen mit „Slotlimits überschreiben“ oder
 * (2) einem Slot-Bereich, der von der Team-Vorlage abweicht (ohne Vorlage: Standardbereich der Rolle).
 * Genehmigte Abweichungen bleiben genehmigt; nur neue brauchen eine neue Genehmigung.
 */

export interface ApprovalIssue {
  kind: 'lim' | 'area'
  key: string
  text: string
}

export interface ApprovalContext {
  limits: readonly SlotLimit[]
  roleName: (id: number) => string
  areaName: (id: number) => string
  /** Standardbereich der Rolle */
  stdArea: (roleId: number) => number
}

/**
 * @param ref Vergleichsgruppen der Team-Vorlage; `null` = eigene Vorlage oder keine → Standardbereich der Rolle
 */
export function approvalIssues(groups: readonly GroupDef[], limitsOverridden: boolean, ref: readonly GroupDef[] | null, ctx: ApprovalContext): ApprovalIssue[] {
  const out: ApprovalIssue[] = []
  if (limitsOverridden) {
    for (const w of checkLimits(groups, ctx.limits, ctx.roleName)) {
      out.push({ kind: 'lim', key: `lim|${w.key}|${w.max ? 'max' : 'min'}`, text: `Begrenzung missachtet – ${w.text}` })
    }
  }
  for (const g of groups) {
    const tg = ref?.find(x => x.key === g.key)
    const pool = tg ? [...tg.slots] : []
    const nm = groupShortName(g.name)
    for (const s of g.slots) {
      const j = pool.findIndex(p => p.roleId === s.roleId)
      const fromTpl = j >= 0
      const expected = fromTpl ? pool[j]!.areaId : ctx.stdArea(s.roleId)
      if (fromTpl) pool.splice(j, 1)
      if (s.areaId !== expected) {
        out.push({
          kind: 'area',
          key: `area|${g.key}|${s.roleId}|${s.areaId}`,
          text: `${nm}: ${ctx.roleName(s.roleId)} – Bereich ${ctx.areaName(expected)} → ${ctx.areaName(s.areaId)}${fromTpl ? '' : ' (Standard der Rolle)'}`,
        })
      }
    }
  }
  return out
}

export interface PendingState {
  pending: boolean
  issues: ApprovalIssue[]
  /** Noch nicht genehmigte Punkte */
  fresh: ApprovalIssue[]
}

export function pendingState(issues: ApprovalIssue[], approvedKeys: readonly string[] | null): PendingState {
  const keys = new Set(approvedKeys ?? [])
  const fresh = issues.filter(i => !keys.has(i.key))
  return { pending: fresh.length > 0, issues, fresh }
}
