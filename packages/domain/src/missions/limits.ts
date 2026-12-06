import { type GroupDef, groupShortName, type SlotDef } from './types.ts'

/* Begrenzungen (Slotlimits): Min./Max. je Rolle(n) und Geltungsbereich (ME-10 bis ME-12, AD-06). */

export type LimitScope = 'mission' | 'team' | 'gruppe' | 'trupp' | 'fuehrung'

export interface SlotLimit {
  id: number
  roleIds: number[]
  /** „je Rolle“: jede Rolle einzeln zählen, sonst alle zusammen */
  perRole: boolean
  scope: LimitScope
  min: number | null
  max: number | null
  note: string
}

export const SCOPE_LABELS: Record<LimitScope, string> = {
  mission: 'pro Mission',
  team: 'pro Team',
  gruppe: 'pro Gruppe',
  trupp: 'pro Trupp',
  fuehrung: 'in der Führung',
}

export interface LimitViolation {
  /** Stabiler Schlüssel (Genehmigung merkt sich genehmigte Verstöße) */
  key: string
  max: boolean
  roleIds: number[]
  text: string
}

interface Unit { label: string, slots: SlotDef[] }

/** Einheiten, auf die eine Begrenzung angewendet wird */
export function unitsOf(groups: readonly GroupDef[], scope: LimitScope): Unit[] {
  if (scope === 'mission') return [{ label: 'Mission', slots: groups.flatMap(g => g.slots) }]
  const out: Unit[] = []
  for (const g of groups) {
    const nm = groupShortName(g.name)
    if (scope === 'team' || (scope === 'gruppe' && g.kind === 'gruppe') || (scope === 'fuehrung' && g.kind === 'fuehrung')) out.push({ label: nm, slots: g.slots })
    if (scope === 'trupp') {
      if (g.squads.length) {
        g.squads.forEach((sq, i) => {
          const ss = g.slots.filter(s => s.squadKey === sq.key)
          if (ss.length) out.push({ label: `${nm} · Trupp ${i + 1}`, slots: ss })
        })
      }
      else out.push({ label: nm, slots: g.slots })
    }
  }
  return out
}

/** Für Ausbildungsgruppen gelten keine Begrenzungen: sie zählen weder mit, noch werden sie geprüft. */
export function limitsApply(g: Pick<GroupDef, 'kind'>): boolean {
  return g.kind !== 'ausbildung'
}

/**
 * Alle Verstöße einer Slotliste gegen die Begrenzungen. Aktive Gruppen („Aus“ zählt nicht) übergibt der Aufrufer;
 * Ausbildungsgruppen werden hier ausgelassen.
 */
export function checkLimits(all: readonly GroupDef[], limits: readonly SlotLimit[], roleName: (id: number) => string): LimitViolation[] {
  const groups = all.filter(limitsApply)
  const out: LimitViolation[] = []
  for (const r of limits) {
    if (!r.roleIds.length || (r.min === null && r.max === null)) continue
    const sets = r.perRole ? r.roleIds.map(id => [id]) : [r.roleIds]
    for (const u of unitsOf(groups, r.scope)) {
      for (const set of sets) {
        const n = u.slots.filter(s => set.includes(s.roleId)).length
        const lbl = set.map(roleName).join(' / ')
        const key = `${r.id}|${u.label}|${set.join(',')}`
        if (r.max !== null && n > r.max) out.push({ key, max: true, roleIds: set, text: `${u.label}: ${lbl} ${n}× – max. ${r.max} ${SCOPE_LABELS[r.scope]}` })
        if (r.min !== null && n < r.min) out.push({ key, max: false, roleIds: set, text: `${u.label}: ${lbl} ${n}× – mind. ${r.min} ${SCOPE_LABELS[r.scope]}` })
      }
    }
  }
  return out
}

/**
 * Würde Rolle `roleId` auf dem Slot (Gruppe gi, Position si) eine neue Max-Überschreitung erzeugen?
 * Dann ist sie im Editor nicht wählbar (ME-11). Bestehende Überschreitungen sperren nicht zusätzlich.
 */
export function maxBlocked(groups: readonly GroupDef[], gi: number, si: number, roleId: number, limits: readonly SlotLimit[], roleName: (id: number) => string): LimitViolation | null {
  if (groups[gi] && !limitsApply(groups[gi])) return null
  const before = new Set(checkLimits(groups, limits, roleName).filter(v => v.max).map(v => v.key))
  const sim = groups.map((g, j) => j !== gi ? g : { ...g, slots: g.slots.map((s, k) => k === si ? { ...s, roleId } : s) })
  return checkLimits(sim, limits, roleName).find(v => v.max && !before.has(v.key) && v.roleIds.includes(roleId)) ?? null
}

/** Neue Slots: würde ein zusätzlicher Slot mit dieser Rolle in Gruppe gi ein Maximum überschreiten? */
export function maxBlockedAdd(groups: readonly GroupDef[], gi: number, slot: SlotDef, limits: readonly SlotLimit[], roleName: (id: number) => string): LimitViolation | null {
  if (groups[gi] && !limitsApply(groups[gi])) return null
  const sim = groups.map((g, j) => j !== gi ? g : { ...g, slots: [...g.slots, slot] })
  return maxBlocked(sim, gi, sim[gi]!.slots.length - 1, slot.roleId, limits, roleName)
}
