import { type Assignment, type GroupDef, groupShortName, parseSlotKey, type SlotCondition, slotKey } from './types.ts'

/*
 * Bedingungen der Slots (SR-12 bis SR-18). „Voll“ zählt die Slots eines Teams ohne eigene Bedingung.
 * Einsteigerslots = offene, freie Slots mit Grundfreigabe-Rolle; die Bedingung „Einsteigerslots belegt“ öffnet erst,
 * wenn keiner mehr frei ist. Gruppen „bei Bedarf“ sind gesperrt, bis der Zeus sie freigibt. Ausgeschaltete Gruppen
 * („Aus“) gehören nicht zur Mission: ihre Slots sind nie offen und zählen weder als frei noch als gesperrt.
 */

export interface MissionEval {
  /** Ist der Slot (Gruppe, Position) offen? */
  open: (groupKey: string, index: number) => boolean
  condOk: (c: SlotCondition | null, group?: GroupDef) => boolean
  total: number
  filled: number
  free: number
  locked: number
}

export function evaluateMission(groups: readonly GroupDef[], assignment: Assignment, isBaseRole: (roleId: number) => boolean): MissionEval {
  const total = Object.keys(assignment).length
  const byKey = new Map(groups.map(g => [g.key, g]))
  const has = (k: string) => assignment[k] !== undefined

  const groupClosed = (g: GroupDef | undefined) => !!g && (g.mode === 'off' || (g.mode === 'on_demand' && !g.isOpen))
  const gCount = (key: string) => {
    const g = byKey.get(key)
    return g ? g.slots.filter((_, i) => has(slotKey(key, i))).length : 0
  }
  const gFull = (key: string) => {
    const g = byKey.get(key)
    return !!g && g.slots.every((s, i) => s.condition !== null || has(slotKey(key, i)))
  }

  let einstFree: number | null = null
  function einsteigerFree(): number {
    if (einstFree !== null) return einstFree
    einstFree = 0 // Schutz vor Rekursion
    let n = 0
    for (const g of groups) {
      if (groupClosed(g)) continue
      g.slots.forEach((s, i) => {
        const k = s.condition?.k
        if (k === 'E' || k === 'wb' || has(slotKey(g.key, i)) || !isBaseRole(s.roleId)) return
        if (condOk(s.condition, g)) n++
      })
    }
    einstFree = n
    return n
  }

  function condOk(c: SlotCondition | null, group?: GroupDef): boolean {
    if (groupClosed(group)) return false
    if (!c) return true
    switch (c.k) {
      case 'wb': return !!group?.isOpen
      case 'E': return einsteigerFree() === 0
      case 'total': return total > c.n
      case 'count': return gCount(c.group) > c.n
      case 'full': return c.teams.length > 0 && c.teams.every(gFull)
      case 'slots': return c.slots.length > 0 && c.slots.every(has)
      case 'multi': return c.parts.length > 0 && (c.op === 'or' ? c.parts.some(p => condOk(p, group)) : c.parts.every(p => condOk(p, group)))
    }
  }

  let filled = 0
  let free = 0
  let locked = 0
  for (const g of groups) {
    g.slots.forEach((s, i) => {
      if (has(slotKey(g.key, i))) filled++
      else if (g.mode === 'off') return
      else if (condOk(s.condition, g)) free++
      else locked++
    })
  }
  return {
    open: (gk, i) => {
      const g = byKey.get(gk)
      const s = g?.slots[i]
      return !!s && condOk(s.condition, g)
    },
    condOk,
    total,
    filled,
    free,
    locked,
  }
}

/** Beschriftung einer Slot-Bezeichnung „Alpha Sanitäter“ für Bedingungen */
export function slotKeyLabel(key: string, groups: readonly GroupDef[], roleName: (id: number) => string): string {
  const p = parseSlotKey(key)
  const g = p && groups.find(x => x.key === p.group)
  const s = g && g.slots[p!.index]
  return s ? `${groupShortName(g!.name)} ${roleName(s.roleId)}` : `Slot ${key}`
}

/** Text der Bedingung, wie er am gesperrten Slot steht („wenn Alpha voll“, „ab 15 Spielern“) */
export function conditionLabel(c: SlotCondition | null, groups: readonly GroupDef[], roleName: (id: number) => string): string {
  if (!c) return ''
  const nm = (key: string) => groupShortName(groups.find(g => g.key === key)?.name ?? key)
  switch (c.k) {
    case 'wb': return 'bei Bedarf'
    case 'E': return 'wenn Einsteigerslots belegt'
    case 'total': return `ab ${c.n + 1} Spielern`
    case 'count': return `ab ${c.n + 1} in ${nm(c.group)}`
    case 'full': return `wenn ${c.teams.map(nm).join(' & ')} voll`
    case 'slots': return c.slots.length ? `wenn ${c.slots.map(k => slotKeyLabel(k, groups, roleName)).join(' & ')} besetzt` : 'wenn Slot(s) besetzt – noch keiner gewählt'
    case 'multi': {
      const parts = c.parts.map(p => conditionLabel(p, groups, roleName).replace(/^wenn /, '')).filter(Boolean)
      return parts.length ? `wenn ${parts.join(c.op === 'or' ? ' ODER ' : ' UND ')}` : 'kombiniert – noch keine Bedingung'
    }
  }
}

/** Grund, warum ein freier Slot gesperrt ist (SR-19) */
export function lockReason(g: GroupDef, index: number, groups: readonly GroupDef[], roleName: (id: number) => string): string {
  if (g.mode === 'on_demand' && !g.isOpen) return 'bei Bedarf'
  return conditionLabel(g.slots[index]?.condition ?? null, groups, roleName) || 'gesperrt'
}

/** Bedingung prüfen und bereinigen (Eingaben aus dem Editor): bekannte Formen, Zahlen ≥ 0 */
export function normalizeCondition(c: unknown): SlotCondition | null {
  if (!c || typeof c !== 'object') return null
  const o = c as Record<string, unknown>
  const n = Math.max(0, Math.floor(Number(o.n) || 0))
  const strs = (v: unknown) => Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 50) : []
  switch (o.k) {
    case 'wb': return { k: 'wb' }
    case 'E': return { k: 'E' }
    case 'total': return { k: 'total', n }
    case 'count': return { k: 'count', group: String(o.group ?? ''), n }
    case 'full': return { k: 'full', teams: strs(o.teams) }
    case 'slots': return { k: 'slots', slots: strs(o.slots) }
    case 'multi': return { k: 'multi', op: o.op === 'or' ? 'or' : 'and', parts: (Array.isArray(o.parts) ? o.parts : []).slice(0, 10).map(normalizeCondition).filter((x): x is SlotCondition => !!x) }
    default: return null
  }
}
