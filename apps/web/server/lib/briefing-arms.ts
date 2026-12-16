/**
 * Bewaffnung je Mission (WUN-71): Beim Missionsende friert das Portal die Katalog-Bewaffnung der Fahrzeuge ohne
 * eigene Liste im Briefing ein (`std`), damit spätere Katalog-Änderungen vergangene Missionen nicht mehr verändern.
 * Aufgerufen beim Beenden (Leitung, automatisch, AAR) und beim Ansehen abgeschlossener Missionen (für Missionen, die
 * vor dieser Änderung endeten oder deren Briefing danach noch Fahrzeuge bekam).
 */
import { eq, schema as s } from '@eudef/db'
import { type BriefingBlock, freezeVehicleArms, needsArmsFreeze } from '@eudef/domain'
import { listVehicles } from './catalog-vehicles.ts'
import type { Db } from './people.ts'

/** Friert ein und gibt die (ggf. geänderten) Briefing-Daten zurück; ohne `data` liest es das Briefing selbst */
export async function freezeMissionArms(db: Db, missionId: number, data?: unknown): Promise<unknown> {
  let cur = data
  if (cur === undefined) {
    const [brief] = await db.select({ data: s.briefing.data }).from(s.briefing).where(eq(s.briefing.missionId, missionId))
    if (!brief) return undefined
    cur = brief.data
  }
  const blocks = (cur as { blocks?: unknown } | null)?.blocks
  if (!Array.isArray(blocks) || !needsArmsFreeze(blocks as BriefingBlock[])) return cur
  const next = structuredClone(cur) as { blocks: BriefingBlock[] }
  const ids = next.blocks.flatMap(b => (b.t === 'fahrzeuge' ? b.d.vehicles ?? [] : [])).flatMap(x => (x.vid ? [x.vid] : []))
  const catalog = new Map((await listVehicles(db, ids)).map(v => [v.id, v.arms]))
  if (!freezeVehicleArms(next.blocks, catalog)) return cur
  await db.update(s.briefing).set({ data: next as unknown as Record<string, unknown> }).where(eq(s.briefing.missionId, missionId))
  return next
}

/**
 * Vorschläge „Schon genutzt“: Namen, die in Missionen schon für ein Katalog-Fahrzeug eingetragen wurden, je Fahrzeug
 * nach Häufigkeit (höchstens 30). Liest alle Briefings; das sind wenige hundert Zeilen.
 */
export async function usedVehicleArms(db: Db): Promise<Map<number, string[]>> {
  const rows = await db.select({ data: s.briefing.data }).from(s.briefing)
  const count = new Map<number, Map<string, { n: string, k: number }>>()
  for (const r of rows) {
    const blocks = (r.data as { blocks?: unknown } | null)?.blocks
    if (!Array.isArray(blocks)) continue
    for (const b of blocks as BriefingBlock[]) {
      if (b?.t !== 'fahrzeuge') continue
      for (const x of b.d?.vehicles ?? []) {
        if (!x.vid || !Array.isArray(x.arms)) continue
        const m = count.get(x.vid) ?? new Map<string, { n: string, k: number }>()
        count.set(x.vid, m)
        for (const a of x.arms) {
          const n = typeof a?.n === 'string' ? a.n.trim() : ''
          if (!n) continue
          const e = m.get(n.toLowerCase()) ?? { n, k: 0 }
          e.k++
          m.set(n.toLowerCase(), e)
        }
      }
    }
  }
  return new Map([...count].map(([vid, m]) => [vid, [...m.values()].sort((a, z) => z.k - a.k || a.n.localeCompare(z.n, 'de')).slice(0, 30).map(e => e.n)]))
}
