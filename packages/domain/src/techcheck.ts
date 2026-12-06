/*
 * Techcheck mit neuen Anwärtern: Ergebnis als interne Notiz in der Akte.
 * Der Text folgt dem Aufbau der bisherigen Discord-Notiz (Techcheck, Datum, GB, gefunden über, Arma-Erfahrung,
 * ACE, KAT, ACRE) und hängt die erweiterten Punkte nur an, wenn sie ausgefüllt sind.
 */
import { formatGermanDate, parseIsoDate } from './time.ts'

export const TECHCHECK_EXPERIENCE = ['Keine', 'Wenig', 'Mittel', 'Viel'] as const
export type TechcheckExperience = typeof TECHCHECK_EXPERIENCE[number]

/** Mod-Kenntnisse wie in der Discord-Notiz */
export const TECHCHECK_MODS = [
  { key: 'ace', label: 'ACE' },
  { key: 'kat', label: 'KAT' },
  { key: 'acre', label: 'ACRE' },
] as const
export type TechcheckModKey = typeof TECHCHECK_MODS[number]['key']

/** Technische Prüfpunkte im Gespräch */
export const TECHCHECK_CHECKS = [
  { key: 'teamspeak', label: 'TeamSpeak' },
  { key: 'microphone', label: 'Mikrofon' },
  { key: 'radio', label: 'Funk (ACRE)' },
  { key: 'modset', label: 'Modset geladen' },
  { key: 'server', label: 'Server-Join' },
] as const
export type TechcheckCheckKey = typeof TECHCHECK_CHECKS[number]['key']

export const TECHCHECK_RESULTS = [
  { key: 'passed', label: 'bestanden' },
  { key: 'retry', label: 'wiederholen' },
  { key: 'failed', label: 'nicht bestanden' },
] as const
export type TechcheckResult = typeof TECHCHECK_RESULTS[number]['key']

export interface TechcheckInput {
  /** Tag des Techchecks, YYYY-MM-DD */
  day: string
  birthYear: number | null
  foundVia: string
  experience: TechcheckExperience | null
  /** Gespielte Stunden laut Steam, optional */
  armaHours: number | null
  /** Kenntnisse: true = ja, false = nein, null = nicht gefragt */
  mods: Partial<Record<TechcheckModKey, boolean | null>>
  /** Prüfpunkte: true = ok, false = Problem, null = nicht geprüft */
  checks: Partial<Record<TechcheckCheckKey, boolean | null>>
  /** Vorhandene Creator-DLCs (Namen) */
  dlcs: string[]
  /** Frühere Einheiten / Clans */
  previousUnits: string
  remark: string
  result: TechcheckResult | null
}

export const TECHCHECK_MIN_BIRTH_YEAR = 1930

/** Fehler der Eingabe, leer = gültig */
export function techcheckIssues(input: TechcheckInput): string[] {
  const out: string[] = []
  const day = parseIsoDate(input.day)
  if (!day) out.push('Bitte ein gültiges Datum angeben.')
  if (input.birthYear !== null) {
    const max = day?.year ?? new Date().getUTCFullYear()
    if (!Number.isInteger(input.birthYear) || input.birthYear < TECHCHECK_MIN_BIRTH_YEAR || input.birthYear > max) {
      out.push(`Das Geburtsjahr muss zwischen ${TECHCHECK_MIN_BIRTH_YEAR} und ${max} liegen.`)
    }
  }
  if (input.armaHours !== null && (!Number.isFinite(input.armaHours) || input.armaHours < 0 || input.armaHours > 100000)) {
    out.push('Die Arma-Stunden müssen eine Zahl ab 0 sein.')
  }
  return out
}

/** Alter im Jahr des Techchecks (ohne Geburtstag nur ungefähr) */
export function techcheckAge(birthYear: number, day: string): number | null {
  const d = parseIsoDate(day)
  return d ? d.year - birthYear : null
}

const yesNo = (v: boolean) => (v ? 'ja' : 'nein')
const okProblem = (v: boolean) => (v ? 'ok' : 'Problem')

/** Text der internen Notiz; `name` ist das Callsign des Anwärters */
export function formatTechcheck(name: string, input: TechcheckInput): string {
  const lines = [`Techcheck: ${name}`, formatGermanDate(input.day)]
  if (input.birthYear !== null) {
    const age = techcheckAge(input.birthYear, input.day)
    lines.push(`GB: ${input.birthYear}${age !== null ? ` (ca. ${age} J.)` : ''}`)
  }
  if (input.foundVia.trim()) lines.push(`gefunden über: ${input.foundVia.trim()}`)
  if (input.experience || input.armaHours !== null) {
    const hours = input.armaHours !== null ? `${input.armaHours.toLocaleString('de-DE')} h` : ''
    lines.push(`Arma 3 Erfahrung: ${[input.experience, hours && (input.experience ? `(${hours})` : hours)].filter(Boolean).join(' ')}`)
  }
  for (const m of TECHCHECK_MODS) {
    const v = input.mods[m.key]
    if (typeof v === 'boolean') lines.push(`${m.label}: ${yesNo(v)}`)
  }
  if (input.previousUnits.trim()) lines.push(`Frühere Einheiten: ${input.previousUnits.trim()}`)
  const checks = TECHCHECK_CHECKS.filter(c => typeof input.checks[c.key] === 'boolean')
    .map(c => `${c.label} ${okProblem(input.checks[c.key] as boolean)}`)
  if (checks.length) lines.push(`Technik: ${checks.join(', ')}`)
  if (input.dlcs.length) lines.push(`DLCs: ${input.dlcs.join(', ')}`)
  if (input.result) lines.push(`Ergebnis: ${TECHCHECK_RESULTS.find(r => r.key === input.result)!.label}`)
  if (input.remark.trim()) lines.push(`Bemerkung: ${input.remark.trim()}`)
  return lines.join('\n')
}

/** Der Punkt der Aufnahme-Checkliste, der zum Techcheck gehört (Demo: „Techcheck“) */
export function isTechcheckStep(text: string): boolean {
  return /tech\s*-?\s*check/i.test(text)
}
