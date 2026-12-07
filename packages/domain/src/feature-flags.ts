/*
 * Entwicklerportal › 07 Feature-Schalter: Neues geht hinter einem Schalter live und wird stufenweise freigegeben,
 * Aus → Superuser → Tester → Alle. Welche Schalter es gibt, legt der Code fest (FEATURE_FLAGS, damit Prüfungen im Code
 * typsicher sind); die aktuelle Stufe je Schalter steht in der Datenbank (feature_flag) und wirkt sofort, ohne Deploy.
 * Unbekannte Schlüssel aus der Datenbank (ausgebaute Schalter) zählen nicht, fehlende Einträge haben die Standardstufe.
 * Reine Regeln ohne Datenbank: Stufe je Betrachter, Prüfung des Verzeichnisses, Hinweis zum Ausbauen.
 */

export const FEATURE_STAGES = ['off', 'su', 'test', 'all'] as const
export type FeatureStage = (typeof FEATURE_STAGES)[number]

export const FEATURE_STAGE_LABEL: Record<FeatureStage, string> = { off: 'Aus', su: 'Superuser', test: 'Tester', all: 'Alle' }
export const FEATURE_STAGE_TEXT: Record<FeatureStage, string> = {
  off: 'Niemand sieht es, auch du nicht.',
  su: 'Nur Superuser.',
  test: 'Superuser und die Tester-Liste.',
  all: 'Alle Mitglieder.',
}

/** Ab so vielen Tagen „für alle“ schlägt die Seite vor, den Schalter im Code auszubauen */
export const FEATURE_CLEANUP_DAYS = 14

export interface FeatureFlagDef {
  /** Schlüssel „bereich.name“, klein, z. B. dashboard.tickets */
  key: string
  title: string
  description: string
  /** Bereich des Portals (Anzeige) */
  area: string
  /** Stufe ohne Eintrag in der Datenbank */
  defaultStage: FeatureStage
  /** PR, mit dem der Schalter kam (Nummer im Portal-Repo) */
  pr?: number
}

/**
 * Verzeichnis aller Schalter. Neuer Schalter: hier eintragen (Standard meist „off“), im Code mit
 * `featureEnabled(db, key, viewer)` (Server) bzw. `useFeature(key)` (Seite) prüfen und mit `<FeatureBeta flag="…" />`
 * kennzeichnen. Ausbauen: Eintrag und Prüfungen entfernen; der alte Datenbankeintrag stört nicht.
 */
export const FEATURE_FLAGS = [
  {
    key: 'dashboard.tickets',
    title: 'Dashboard: Meine Tickets',
    description: 'Karte auf dem Dashboard mit den eigenen offenen Tickets aus „Feedback & Wünsche“ (Nummer, Titel, Stand) und dem Weg dorthin.',
    area: 'Dashboard',
    defaultStage: 'off',
  },
] as const satisfies readonly FeatureFlagDef[]

export type FeatureKey = (typeof FEATURE_FLAGS)[number]['key']

export const isFeatureStage = (v: unknown): v is FeatureStage => typeof v === 'string' && (FEATURE_STAGES as readonly string[]).includes(v)
export const isFeatureKey = (v: unknown): v is FeatureKey => typeof v === 'string' && FEATURE_FLAGS.some(f => f.key === v)
export const featureFlagDef = (key: string): FeatureFlagDef | null => FEATURE_FLAGS.find(f => f.key === key) ?? null

/** Stufen in Erprobung: dort tragen die Teile „BETA“ und den Knopf „Rückmeldung“ */
export const isBetaStage = (stage: FeatureStage) => stage === 'su' || stage === 'test'

const KEY_RE = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/

/** Fehler im Verzeichnis (leer = in Ordnung): Schlüsselform, doppelte Schlüssel, Texte, Standardstufe, PR */
export function featureFlagProblems(defs: readonly FeatureFlagDef[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const d of defs) {
    if (!KEY_RE.test(d.key) || d.key.length > 64) out.push(`${d.key}: Schlüssel muss „bereich.name“ sein (klein, höchstens 64 Zeichen)`)
    if (seen.has(d.key)) out.push(`${d.key}: Schlüssel doppelt`)
    seen.add(d.key)
    if (!d.title.trim() || d.title.length > 120) out.push(`${d.key}: Titel fehlt oder ist zu lang`)
    if (!d.description.trim()) out.push(`${d.key}: Beschreibung fehlt`)
    if (!d.area.trim()) out.push(`${d.key}: Bereich fehlt`)
    if (!isFeatureStage(d.defaultStage)) out.push(`${d.key}: unbekannte Standardstufe`)
    if (d.pr !== undefined && (!Number.isInteger(d.pr) || d.pr <= 0)) out.push(`${d.key}: PR-Nummer ungültig`)
  }
  return out
}

/**
 * Wirksame Stufe je Schalter aus dem Verzeichnis und den Datenbankzeilen: unbekannte Schlüssel und ungültige Stufen
 * zählen nicht, fehlende Schalter haben ihre Standardstufe.
 */
export function resolveFeatureStages<K extends string>(
  defs: readonly { key: K, defaultStage: FeatureStage }[],
  rows: readonly { key: string, stage: string }[],
): Record<K, FeatureStage> {
  const stored = new Map(rows.filter(r => isFeatureStage(r.stage)).map(r => [r.key, r.stage as FeatureStage]))
  const out = {} as Record<K, FeatureStage>
  for (const d of defs) out[d.key] = stored.get(d.key) ?? d.defaultStage
  return out
}

/** Wer schaut: freigeschaltetes Mitglied, ggf. Superuser oder auf der Tester-Liste; null = nicht angemeldet/freigeschaltet */
export interface FeatureViewer {
  isSuperuser: boolean
  isTester: boolean
}

/** Sieht diese Person einen Schalter in dieser Stufe? Aus: niemand · Superuser · Tester: Tester und Superuser · Alle: alle Mitglieder */
export function stageAllows(stage: FeatureStage, viewer: FeatureViewer | null): boolean {
  if (!viewer) return false
  switch (stage) {
    case 'all': return true
    case 'test': return viewer.isSuperuser || viewer.isTester
    case 'su': return viewer.isSuperuser
    default: return false
  }
}

/** Für den Browser: welche Schalter die Person sieht und welche davon als BETA gekennzeichnet sind */
export function viewerFeatures<K extends string>(stages: Record<K, FeatureStage>, viewer: FeatureViewer | null): { on: K[], beta: K[] } {
  const keys = Object.keys(stages) as K[]
  const on = keys.filter(k => stageAllows(stages[k], viewer))
  return { on, beta: on.filter(k => isBetaStage(stages[k])) }
}

/** Seit FEATURE_CLEANUP_DAYS Tagen für alle und keine offene Rückmeldung → Schalter im Code ausbauen? */
export function featureCleanupDue(stage: FeatureStage, since: Date | string | null, openFeedback: number, now: Date): boolean {
  if (stage !== 'all' || !since || openFeedback > 0) return false
  const at = typeof since === 'string' ? Date.parse(since) : since.getTime()
  return Number.isFinite(at) && now.getTime() - at >= FEATURE_CLEANUP_DAYS * 24 * 3600 * 1000
}

/** Titel des FED-Tickets aus einer Beta-Rückmeldung */
export function featureFeedbackTitle(def: Pick<FeatureFlagDef, 'title'>, title: string): string {
  return `Beta ${def.title}: ${title.trim()}`.slice(0, 160)
}

/** Text des FED-Tickets: Rückmeldung und Bezug auf den Schalter (Board ohne eigene Anzeige des Bezugs) */
export function featureFeedbackBody(def: Pick<FeatureFlagDef, 'key'>, stage: FeatureStage, body: string): string {
  return `${body.trim()}\n\n— Rückmeldung zur Beta, Feature-Schalter ${def.key} (Stufe ${FEATURE_STAGE_LABEL[stage]})`
}
