/* Erwartete Stunden je Slot (MI-18): eigener Bereich voll, Weitergabe an weitere Bereiche × Faktor. */

export interface AreaInfo {
  id: number
  code: string
  transfers: readonly { toAreaId: number, factor: number }[]
}

export function distributeHours(areas: readonly AreaInfo[], areaId: number, hours: number): Map<number, number> {
  const out = new Map<number, number>()
  const a = areas.find(x => x.id === areaId) ?? areas[0]
  if (!a) return out
  out.set(a.id, hours)
  for (const t of a.transfers) {
    if (t.toAreaId === a.id) continue
    out.set(t.toAreaId, (out.get(t.toAreaId) ?? 0) + hours * t.factor)
  }
  return out
}

function fmt(n: number): string {
  return (Math.round(n * 100) / 100).toString().replace('.', ',')
}

/** „4 h Fhr · 4 h KI · 1 h ZgF“ */
export function hoursText(areas: readonly AreaInfo[], areaId: number, hours: number): string {
  const d = distributeHours(areas, areaId, hours)
  const code = (id: number) => areas.find(a => a.id === id)?.code ?? ''
  return [...d.entries()].filter(([, v]) => v > 0).map(([id, v]) => `${fmt(v)} h ${code(id)}`).join(' · ')
}

/** Geplante Dauer in Stunden (über Mitternacht korrekt), Standard 4 h */
export function plannedHours(startsAt: Date, endsAt: Date): number {
  const h = (endsAt.getTime() - startsAt.getTime()) / 36e5
  return h > 0 ? Math.round(h * 100) / 100 : 4
}
