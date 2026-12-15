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

/**
 * Beschriftung einer Slot-Bezeichnung „Alpha Sanitäter“ für Bedingungen. Kommt die Rolle im Team mehrfach vor,
 * hängt die laufende Nummer dran („Alpha Truppführer 2“), damit zwei gleiche Slots unterscheidbar bleiben.
 */
export function slotKeyLabel(key: string, groups: readonly GroupDef[], roleName: (id: number) => string): string {
  const p = parseSlotKey(key)
  const g = p && groups.find(x => x.key === p.group)
  const s = g && g.slots[p!.index]
  if (!s) return `Slot ${key}`
  const same = g!.slots.filter(x => x.roleId === s.roleId).length
  const nr = same > 1 ? ` ${g!.slots.slice(0, p!.index + 1).filter(x => x.roleId === s.roleId).length}` : ''
  return `${groupShortName(g!.name)} ${roleName(s.roleId)}${nr}`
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

/* ------------------------------------------------------------------ Bezüge auf Slots und Teams pflegen */

type WithConditions = { key: string, slots: { condition: SlotCondition | null }[] }

/**
 * Bezüge einer Bedingung umschreiben. `slot`/`team` liefern den neuen Schlüssel oder null, wenn der Bezug wegfällt
 * (Slot oder Team gelöscht): Er verschwindet dann aus der Liste. „Anzahl in Team“ behält den alten Schlüssel,
 * damit die Bedingung nicht still zu „immer offen“ wird – der Editor meldet den fehlenden Bezug.
 */
export function mapConditionRefs(c: SlotCondition | null, slot: (key: string) => string | null, team: (key: string) => string | null = k => k): SlotCondition | null {
  if (!c) return null
  switch (c.k) {
    case 'slots': return { k: 'slots', slots: c.slots.map(slot).filter((x): x is string => !!x) }
    case 'full': return { k: 'full', teams: c.teams.map(team).filter((x): x is string => !!x) }
    case 'count': return { k: 'count', group: team(c.group) ?? c.group, n: c.n }
    case 'multi': return { k: 'multi', op: c.op, parts: c.parts.map(p => mapConditionRefs(p, slot, team)).filter((x): x is SlotCondition => !!x) }
    default: return c
  }
}

function remapAll(groups: readonly WithConditions[], slot: (key: string) => string | null, team?: (key: string) => string | null) {
  for (const g of groups) {
    for (const s of g.slots) {
      if (s.condition) s.condition = mapConditionRefs(s.condition, slot, team)
    }
  }
}

/** Slot i ist an Position j gewandert (Tausch im Editor): Bezüge auf beide Positionen tauschen */
export function swapSlotRefs(groups: readonly WithConditions[], groupKey: string, i: number, j: number): void {
  const a = slotKey(groupKey, i)
  const b = slotKey(groupKey, j)
  remapAll(groups, k => (k === a ? b : k === b ? a : k))
}

/** Slot i wird gelöscht: Bezüge darauf entfallen, spätere Slots rücken eine Position vor. Vor dem Löschen aufrufen. */
export function removeSlotRefs(groups: readonly WithConditions[], groupKey: string, i: number): void {
  remapAll(groups, (k) => {
    const p = parseSlotKey(k)
    if (!p || p.group !== groupKey || p.index < i) return k
    return p.index === i ? null : slotKey(groupKey, p.index - 1)
  })
}

/** Team wird gelöscht: Bezüge auf seine Slots und auf das Team selbst entfallen. Vor dem Löschen aufrufen. */
export function removeGroupRefs(groups: readonly WithConditions[], groupKey: string): void {
  remapAll(groups, k => (parseSlotKey(k)?.group === groupKey ? null : k), k => (k === groupKey ? null : k))
}

/**
 * Ausgeschaltete Teams (Modus „Aus“) beim Anlegen einer Mission weglassen (BUG-23): Sie sollen später im Zeus-Modus
 * nicht wieder auftauchen. Bezüge der übrigen Slots auf sie entfallen wie beim Löschen. Gibt Kopien zurück.
 */
export function withoutOffGroups<G extends WithConditions & { mode: string }>(groups: readonly G[]): G[] {
  const keep = groups.filter(g => g.mode !== 'off').map(g => ({ ...g, slots: g.slots.map(s => ({ ...s })) }))
  for (const g of groups) if (g.mode === 'off') removeGroupRefs(keep, g.key)
  return keep
}

/**
 * Team bekommt einen neuen Schlüssel (Preset ein zweites Mal eingefügt): Bezüge innerhalb des Teams auf sich selbst
 * mitziehen. Gibt eine Kopie zurück.
 */
export function rekeyGroup<G extends WithConditions>(g: G, key: string): G {
  const old = g.key
  if (old === key) return g
  const slot = (k: string) => {
    const p = parseSlotKey(k)
    return p && p.group === old ? slotKey(key, p.index) : k
  }
  const team = (k: string) => (k === old ? key : k)
  return { ...g, key, slots: g.slots.map(s => ({ ...s, condition: mapConditionRefs(s.condition, slot, team) })) }
}

/** Slots, die sicher besetzt sein müssen, damit die Bedingung erfüllt ist (UND: alle Teile, ODER: nur gemeinsame) */
function requiredSlots(c: SlotCondition | null): Set<string> {
  if (!c) return new Set()
  if (c.k === 'slots') return new Set(c.slots)
  if (c.k !== 'multi' || !c.parts.length) return new Set()
  const sets = c.parts.map(requiredSlots)
  if (c.op === 'and') return new Set(sets.flatMap(x => [...x]))
  return new Set([...sets[0]!].filter(k => sets.every(x => x.has(k))))
}

/**
 * Hinweise zur Bedingung eines Slots im Editor: leere Auswahl, fehlende oder ausgeschaltete Bezüge, Bezug auf sich
 * selbst und gegenseitige Abhängigkeit (beide Slots warten aufeinander und öffnen nie).
 */
export function conditionProblems(c: SlotCondition | null, self: string, groups: readonly GroupDef[], roleName: (id: number) => string): string[] {
  if (!c) return []
  const out: string[] = []
  const byKey = new Map(groups.map(g => [g.key, g]))
  const slotOf = (k: string) => {
    const p = parseSlotKey(k)
    const g = p && byKey.get(p.group)
    return g && g.slots[p!.index] ? { g, s: g.slots[p!.index]! } : null
  }
  const walk = (x: SlotCondition) => {
    switch (x.k) {
      case 'slots':
        if (!x.slots.length) out.push('Noch kein Slot gewählt – der Slot bleibt gesperrt.')
        for (const k of x.slots) {
          const t = slotOf(k)
          if (k === self) out.push('Der Slot wartet auf sich selbst und öffnet nie.')
          else if (!t) out.push(`${k} gibt es nicht mehr – bitte neu wählen.`)
          else if (t.g.mode === 'off') out.push(`${slotKeyLabel(k, groups, roleName)} liegt in einem ausgeschalteten Team und wird nie besetzt.`)
        }
        break
      case 'full':
        if (!x.teams.length) out.push('Noch kein Team gewählt – der Slot bleibt gesperrt.')
        for (const k of x.teams) if (!byKey.has(k)) out.push(`Team „${k}“ gibt es nicht mehr.`)
        break
      case 'count':
        if (!byKey.has(x.group)) out.push(`Team „${x.group}“ gibt es nicht mehr.`)
        break
      case 'multi':
        if (!x.parts.length) out.push('Noch keine Bedingung in der Kombination.')
        x.parts.forEach(walk)
        break
    }
  }
  walk(c)
  for (const k of requiredSlots(c)) {
    const t = slotOf(k)
    if (k !== self && t && requiredSlots(t.s.condition).has(self)) out.push(`${slotKeyLabel(k, groups, roleName)} wartet seinerseits auf diesen Slot – keiner der beiden öffnet.`)
  }
  return [...new Set(out)]
}
