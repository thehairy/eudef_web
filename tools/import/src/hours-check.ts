import { hoursAccount } from '@eudef/domain'
import { slug } from './parse.ts'
import type { ImportPlan } from './resolve.ts'
import type { MemberListData } from './staging.ts'

/**
 * Stundenabgleich (AA-31): rechnet die Stundenkonten aus dem Importplan genau wie das Portal (hoursAccount)
 * und vergleicht sie je Mitglied und Bereich mit „Gesamtzeit“ und „Ausbildungszeit“ aus „Liste 2.0“.
 */

export const HOURS_TOLERANCE = 0.1

/**
 * Bekannte Abweichung (Entscheidung 05.12.2026): Die KI-Formel der Mitgliederliste zählt die „Extra“-Zellen
 * dieser Bereiche doppelt. Das Portal zählt jedes Extra einmal; der Bericht weist die Differenz als bekannt aus.
 */
export const KI_DOUBLE_EXTRA_AREAS = ['San', 'FzB', 'Präzi', 'KSupp', 'FSupp', 'LFz', 'AFz'] as const

export interface HoursDiff {
  callsign: string
  area: string
  kind: 'Gesamtzeit' | 'Ausbildungszeit'
  sheet: number
  portal: number
  /** Erklärt durch die bekannte Doppelzählung der Extras in der KI-Formel */
  known: boolean
}

export interface HoursCheck {
  members: number
  /** geprüfte Werte (Mitglied × Bereich × Gesamt/Ausbildung) */
  values: number
  diffs: HoursDiff[]
  /** Bereichsnamen aus „Liste 2.0“, die keinem Bereich zugeordnet werden konnten */
  unknownAreas: string[]
}

const r2 = (n: number) => Math.round(n * 100) / 100

export function checkHours(plan: ImportPlan, list: MemberListData): HoursCheck {
  const areas = plan.master.areas.map((a, i) => ({
    id: i + 1,
    code: a.code,
    transfers: plan.master.areaTransfers.filter(t => t.from === a.code).map(t => ({ toAreaId: plan.master.areas.findIndex(x => x.code === t.to) + 1, factor: t.factor })),
  }))
  const idOf = new Map(areas.map(a => [a.code, a.id]))
  const codeOfSheet = (name: string): string | null => {
    const s = slug(name)
    if (!s) return null
    return plan.master.areas.find(a => slug(a.code) === s || slug(a.name) === s)?.code
      ?? plan.master.areas.find(a => slug(a.name).startsWith(s))?.code
      ?? null
  }

  const imported = new Set(plan.members.map(m => m.callsign))
  const unknownAreas = new Set<string>()
  const diffs: HoursDiff[] = []
  let values = 0
  let members = 0
  for (const m of list.members) {
    if (!imported.has(m.name)) continue
    members++
    const legacy = plan.legacyHours.filter(h => h.callsign === m.name)
    const account = hoursAccount({
      areas,
      legacy: legacy.map(h => ({ areaId: idOf.get(h.area)!, hours: h.hours })),
      participations: plan.operations.flatMap(o => o.participations.filter(p => p.callsign === m.name).map(p => ({ areaId: idOf.get(p.area)!, credit: p.creditHours ?? o.creditHours, held: false }))),
      specials: [],
      trainings: plan.trainings.filter(t => t.participants.includes(m.name)).map(t => ({ areaId: idOf.get(t.area)!, hours: t.hours })),
    })
    const knownKi = r2(legacy.filter(h => (KI_DOUBLE_EXTRA_AREAS as readonly string[]).includes(h.area)).reduce((n, h) => n + h.hours, 0))
    for (const [name, check] of Object.entries(m.checkHours)) {
      const code = codeOfSheet(name)
      if (!code) {
        if (name) unknownAreas.add(name)
        continue
      }
      const acc = account.get(idOf.get(code)!) ?? { operation: 0, training: 0, held: 0 }
      const pairs: [HoursDiff['kind'], number | null, number][] = [['Gesamtzeit', check.total, acc.operation], ['Ausbildungszeit', check.training, acc.training]]
      for (const [kind, sheet, portal] of pairs) {
        values++
        const s = sheet ?? 0
        const diff = r2(s - portal)
        if (Math.abs(diff) <= HOURS_TOLERANCE) continue
        const known = kind === 'Gesamtzeit' && code === 'KI' && knownKi > 0 && Math.abs(diff - knownKi) <= HOURS_TOLERANCE
        diffs.push({ callsign: m.name, area: code, kind, sheet: r2(s), portal: r2(portal), known })
      }
    }
  }
  return { members, values, diffs, unknownAreas: [...unknownAreas] }
}

/** Abschnitt für den Importbericht (enthält Namen → nur in import-data/) */
export function renderHoursCheck(c: HoursCheck): string {
  const open = c.diffs.filter(d => !d.known)
  const known = c.diffs.filter(d => d.known)
  const fmt = (n: number) => n.toString().replace('.', ',')
  const lines = [
    '## Stundenabgleich mit „Liste 2.0“ (AA-31)',
    '',
    `${c.members} Mitglieder, ${c.values} Werte geprüft (Toleranz ${fmt(HOURS_TOLERANCE)} h). Abweichungen: **${open.length}**, davon bekannt: ${known.length}.`,
    '',
  ]
  const table = (list: HoursDiff[]) => [
    '| Mitglied | Bereich | Wert | Sheets | Portal | Differenz |',
    '|---|---|---|---:|---:|---:|',
    ...list.map(d => `| ${d.callsign} | ${d.area} | ${d.kind} | ${fmt(d.sheet)} | ${fmt(d.portal)} | ${fmt(r2(d.sheet - d.portal))} |`),
    '',
  ]
  if (open.length) lines.push('### Offene Abweichungen', '', ...table(open))
  if (known.length) {
    lines.push('### Bekannte Abweichungen', '', 'Die KI-Formel der Mitgliederliste zählt die „Extra“-Stunden von San, FzB, Präzi, KSupp, FSupp, LFz und AFz doppelt. Das Portal zählt jedes Extra einmal (Entscheidung 05.12.2026).', '', ...table(known))
  }
  if (c.unknownAreas.length) lines.push(`Bereiche aus „Liste 2.0“ ohne Zuordnung: ${c.unknownAreas.map(a => `„${a}“`).join(', ')}`, '')
  return lines.join('\n')
}
