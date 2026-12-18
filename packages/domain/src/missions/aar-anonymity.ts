/**
 * Anonyme Feedback-Auswertung (WUN-74): Wer den Bogen ausgefüllt hat, sehen in der Auswertung nur Mitglieder mit
 * „Feedback mit Namen einsehen“. Alle anderen sehen die Kommentare erst, wenn mindestens `minCount` Bögen abgegeben sind,
 * damit sich einzelne Kommentare nicht einer Person zuordnen lassen.
 */
export const AAR_ANONYMITY_SETTING = 'aarAnonymity'

export interface AarAnonymityRule {
  /** Ab so vielen abgegebenen Bögen sind die Kommentare für alle sichtbar (1 = sofort) */
  minCount: number
}

export const DEFAULT_AAR_ANONYMITY: AarAnonymityRule = { minCount: 2 }

export const AAR_ANONYMITY_MAX = 50

/** Gespeicherte Einstellung säubern: ganze Zahl 1–50, sonst Standard */
export function normalizeAarAnonymity(raw: unknown): AarAnonymityRule {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<AarAnonymityRule>
  const n = Math.round(Number(r.minCount))
  return { minCount: Number.isFinite(n) && n >= 1 && n <= AAR_ANONYMITY_MAX ? n : DEFAULT_AAR_ANONYMITY.minCount }
}

/** Sieht dieser Betrachter die Kommentare? Mit „Feedback mit Namen einsehen“ immer, sonst erst ab `minCount` Abgaben */
export function aarCommentsVisible(rule: AarAnonymityRule, submitted: number, withNames: boolean): boolean {
  return withNames || submitted >= rule.minCount
}
