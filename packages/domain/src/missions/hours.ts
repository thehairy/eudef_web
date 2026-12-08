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

/** Weitergabe eines Rohwerts auf die Bereiche (austauschbar je Version der Rechenregel „Stunden“) */
export type DistributeHours = typeof distributeHours

/** „4 h Fhr · 4 h KI · 1 h ZgF“ */
export function hoursText(areas: readonly AreaInfo[], areaId: number, hours: number, distribute: DistributeHours = distributeHours): string {
  const d = distribute(areas, areaId, hours)
  const code = (id: number) => areas.find(a => a.id === id)?.code ?? ''
  return [...d.entries()].filter(([, v]) => v > 0).map(([id, v]) => `${fmt(v)} h ${code(id)}`).join(' · ')
}

/** Geplante Dauer in Stunden (über Mitternacht korrekt), Standard 4 h */
export function plannedHours(startsAt: Date, endsAt: Date): number {
  const h = (endsAt.getTime() - startsAt.getTime()) / 36e5
  return h > 0 ? Math.round(h * 100) / 100 : 4
}

/* ------------------------------------------------------------------ Stundenkonten (ZR-01 bis ZR-04) */

export interface AccountInput {
  areas: readonly AreaInfo[]
  /** Altstunden („Extra“ der Mitgliederliste): Rohwert je Bereich, wird wie eine Teilnahme weitergegeben */
  legacy: readonly { areaId: number, hours: number }[]
  /** Teilnahmen mit Gutschrift; `held` = zurückgehalten bis zum Pflicht-Feedback */
  participations: readonly { areaId: number, credit: number, held: boolean }[]
  /** Besondere Zeiten: Gutschrift oder Abzug, ohne Weitergabe */
  specials: readonly { kind: 'operation' | 'training', areaId: number, hours: number }[]
  /** Ausbildungszeit-Buchungen (Ausbildung, Ausbilder-Anteil, zusätzliche Zeit) – ohne Weitergabe */
  trainings: readonly { areaId: number, hours: number }[]
}

export interface AreaAccount {
  /** Einsatzzeit (zählt für Beförderung) */
  operation: number
  /** Ausbildungszeit (zählt nicht) */
  training: number
  /** Einsatzzeit, die bis zum Feedback zurückgehalten wird (nicht in `operation` enthalten) */
  held: number
}

const r2 = (n: number) => Math.round(n * 100) / 100

/**
 * Stundenkonto je Bereich. Einsatzzeit = Altstunden + Teilnahmen, beide weitergegeben per Faktor (nicht verkettet),
 * + besondere Einsatzzeit. Ausbildungszeit = Buchungen + besondere Ausbildungszeit. Zurückgehaltene Teilnahmen
 * zählen erst nach dem Feedback.
 */
export function hoursAccount(input: AccountInput, distribute: DistributeHours = distributeHours): Map<number, AreaAccount> {
  const out = new Map<number, AreaAccount>(input.areas.map(a => [a.id, { operation: 0, training: 0, held: 0 }]))
  const acc = (id: number) => {
    let a = out.get(id)
    if (!a) out.set(id, a = { operation: 0, training: 0, held: 0 })
    return a
  }
  const raw = new Map<number, number>()
  const rawHeld = new Map<number, number>()
  for (const l of input.legacy) raw.set(l.areaId, (raw.get(l.areaId) ?? 0) + l.hours)
  for (const p of input.participations) {
    const m = p.held ? rawHeld : raw
    m.set(p.areaId, (m.get(p.areaId) ?? 0) + p.credit)
  }
  /* Besondere Einsatzzeit wird wie gespielte Zeit weitergegeben (wie „Extra“ im STTool der Sheets) */
  for (const x of input.specials) if (x.kind === 'operation') raw.set(x.areaId, (raw.get(x.areaId) ?? 0) + x.hours)
  for (const [id, h] of raw) for (const [to, v] of distribute(input.areas, id, h)) acc(to).operation += v
  for (const [id, h] of rawHeld) for (const [to, v] of distribute(input.areas, id, h)) acc(to).held += v
  for (const x of input.specials) if (x.kind !== 'operation') acc(x.areaId).training += x.hours
  for (const t of input.trainings) acc(t.areaId).training += t.hours
  for (const a of out.values()) {
    a.operation = r2(a.operation)
    a.training = r2(a.training)
    a.held = r2(a.held)
  }
  return out
}

/* ------------------------------------------------------------------ 06.2 Bereiche (AD-11, AD-25, AD-26) */

export const TRAINER_FACTOR_DEFAULT = 0.5

/** Ausbilder-Faktor: 0 bis 2, sonst Standard 0,5 */
export function trainerFactorOf(v: unknown): number {
  const f = typeof v === 'number' ? v : Number.parseFloat(String(v ?? '').replace(',', '.'))
  return Number.isFinite(f) && f >= 0 && f <= 2 ? f : TRAINER_FACTOR_DEFAULT
}

export interface AreaDraft {
  id: number | null
  code: string
  name: string
  color: string
  transfers: { toAreaId: number, factor: number }[]
}

/** Prüft die Bereichsliste aus 06.2: Kürzel und Name Pflicht, Kürzel eindeutig, Faktor über 0 bis 5, kein Ziel doppelt */
export function areaIssues(list: readonly AreaDraft[]): string[] {
  const issues: string[] = []
  const seen = new Set<string>()
  for (const a of list) {
    const code = a.code.trim()
    if (!code || !a.name.trim()) issues.push('Kürzel und Name angeben.')
    else if (seen.has(code.toLowerCase())) issues.push(`Kürzel ${code} gibt es schon.`)
    seen.add(code.toLowerCase())
    const to = new Set<number>()
    for (const t of a.transfers) {
      if (!(t.factor > 0 && t.factor <= 5)) issues.push(`${code || 'Bereich'}: Faktor über 0 bis 5 angeben.`)
      if (a.id != null && t.toAreaId === a.id) issues.push(`${code}: Ein Bereich gibt keine Zeit an sich selbst weiter.`)
      if (to.has(t.toAreaId)) issues.push(`${code}: Ziel doppelt.`)
      to.add(t.toAreaId)
    }
  }
  return [...new Set(issues)]
}
