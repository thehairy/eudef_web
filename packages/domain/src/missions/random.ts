import type { Slotting } from './slotting.ts'
import { type GroupDef, groupCategory, slotKey } from './types.ts'

/*
 * Zufallsverteilung (SR-23 bis SR-25): nur auf freie, offene Slots mit eigener Freigabe.
 * Reihenfolge: erst Slots, die sofort fest wären, dann das erste Team in Reihenfolge (Alpha, Bravo …),
 * zuletzt Unterstützung und Führung.
 */

export interface RandomCandidate {
  key: string
  /** 2 = sofort fest, 1 = fest ab UP */
  weight: 1 | 2
  /** kleiner = zuerst auffüllen */
  team: number
}

/** 0 Infanterie · 1 Unterstützung/bei Bedarf · 2 Führung */
export function teamRank(g: GroupDef): number {
  const c = groupCategory(g)
  return c === 'lead' ? 2 : c === 'sup' ? 1 : 0
}

export function freeSlotsFor(sl: Slotting, memberId: number, opts: { dlcMissing?: (key: string) => boolean } = {}): RandomCandidate[] {
  const out: RandomCandidate[] = []
  sl.input.groups.forEach((g, gi) => {
    const tr = teamRank(g)
    g.slots.forEach((s, i) => {
      const key = slotKey(g.key, i)
      if (sl.input.assignment[key] !== undefined || sl.guestOf(key) !== null || !sl.ev.open(g.key, i)) return
      if (s.fixedMemberId && s.fixedMemberId !== memberId && !sl.fixedHolderAway(s, key)) return
      if (opts.dlcMissing?.(key)) return
      if (sl.rotationBlock(memberId, key)) return
      const code = sl.input.codeOf(memberId, s.roleId)
      const w = code === 'X' ? 2 : code === '1' || code === '2' ? (sl.input.upsPassed >= Number(code) ? 2 : 1) : 0
      if (w) out.push({ key, weight: w as 1 | 2, team: tr * 100 + gi })
    })
  })
  return out
}

export function pickRandom(list: readonly RandomCandidate[], rng: () => number = Math.random): RandomCandidate | null {
  let best = list.filter(x => x.weight === 2)
  if (!best.length) best = [...list]
  if (!best.length) return null
  const first = Math.min(...best.map(x => x.team))
  best = best.filter(x => x.team === first)
  return best[Math.floor(rng() * best.length)] ?? null
}
