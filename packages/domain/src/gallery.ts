/**
 * Einsatz-Galerie (Reiter „04 Bilder“ der Einsatzseite): Regeln ohne Datenbank.
 *
 * - Hochladen dürfen Teilnehmer und Zeus des Einsatzes, ab Missionsbeginn bis n Tage nach dem AAR.
 * - Je Person und Einsatz höchstens n Bilder; der Browser verkleinert vorher (WebP, lange Seite 2560 px, Vorschau 480 px).
 * - Abstimmung: eine Stimme je Mitglied und Woche (Montag bis Sonntag, Berlin), umsetzbar bis Sonntag 23:59.
 *   Wählbar sind Bilder, die in dieser oder der Vorwoche hochgeladen wurden, nie eigene.
 *   Bild der Woche = meiste Stimmen der Woche, bei Gleichstand das früher hochgeladene.
 * - Melden: ab n offenen Meldungen automatisch ausgeblendet, bis ein Moderator freigibt oder löscht.
 * - Löschen durch Moderatoren mit Grund: Papierkorb für n Tage, danach endgültig.
 */
import { addDays } from './members.ts'
import { berlinDate, type IsoDate } from './time.ts'

export const GALLERY_SETTING = 'gallery'

export const GALLERY_PUBLIC_MODES = ['off', 'anon', 'named'] as const
export type GalleryPublicMode = (typeof GALLERY_PUBLIC_MODES)[number]

export interface GallerySettings {
  /** Hochladen bis so viele Tage nach dem AAR (ohne AAR: nach Missionsende) */
  uploadDays: number
  /** Höchstens Bilder je Person und Einsatz */
  maxPerMission: number
  /** Größte Datei vor dem Verkleinern im Browser (MB) */
  maxInputMb: number
  /** Ab so vielen offenen Meldungen automatisch ausgeblendet */
  hideAt: number
  /** Tage im Papierkorb, dann endgültig gelöscht */
  trashDays: number
  /** Abstimmung „Bild der Woche“ an */
  voting: boolean
  /** Bild der Woche auf der öffentlichen Startseite: aus, ohne Namen, mit Name des Uploaders */
  publicWeekly: GalleryPublicMode
}

export const GALLERY_DEFAULTS: GallerySettings = {
  uploadDays: 14,
  maxPerMission: 10,
  maxInputMb: 15,
  hideAt: 2,
  trashDays: 7,
  voting: true,
  publicWeekly: 'off',
}

/** Grenzen der Einstellungen im Adminpanel */
export const GALLERY_LIMITS = {
  uploadDays: [1, 90],
  maxPerMission: [1, 50],
  maxInputMb: [5, 40],
  hideAt: [1, 10],
  trashDays: [1, 30],
} as const satisfies Record<string, readonly [number, number]>

/** Bild nach dem Verkleinern: lange Seite und Vorschau in Pixeln, Obergrenzen beim Server in Bytes */
export const GALLERY_IMAGE = {
  longSide: 2560,
  thumbSide: 480,
  quality: 0.85,
  thumbQuality: 0.78,
  maxLargeBytes: 3 * 1024 * 1024,
  maxThumbBytes: 300 * 1024,
  maxPixels: 4096,
  titleMax: 128,
  noteMax: 256,
} as const

const clampInt = (v: unknown, [lo, hi]: readonly [number, number], d: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d
}

export function normalizeGallerySettings(raw: unknown): GallerySettings {
  const d = GALLERY_DEFAULTS
  if (!raw || typeof raw !== 'object') return { ...d }
  const r = raw as Record<string, unknown>
  return {
    uploadDays: clampInt(r.uploadDays ?? d.uploadDays, GALLERY_LIMITS.uploadDays, d.uploadDays),
    maxPerMission: clampInt(r.maxPerMission ?? d.maxPerMission, GALLERY_LIMITS.maxPerMission, d.maxPerMission),
    maxInputMb: clampInt(r.maxInputMb ?? d.maxInputMb, GALLERY_LIMITS.maxInputMb, d.maxInputMb),
    hideAt: clampInt(r.hideAt ?? d.hideAt, GALLERY_LIMITS.hideAt, d.hideAt),
    trashDays: clampInt(r.trashDays ?? d.trashDays, GALLERY_LIMITS.trashDays, d.trashDays),
    voting: typeof r.voting === 'boolean' ? r.voting : d.voting,
    publicWeekly: GALLERY_PUBLIC_MODES.includes(r.publicWeekly as GalleryPublicMode) ? r.publicWeekly as GalleryPublicMode : d.publicWeekly,
  }
}

/* ── Gründe ─────────────────────────────────────────────────────────────── */

export const GALLERY_REPORT_REASONS = {
  rules: 'Verstößt gegen die Regeln',
  real: 'Echte Person oder echte Daten erkennbar',
  unfit: 'Unpassend',
  other: 'Sonstiges',
} as const
export type GalleryReportReason = keyof typeof GALLERY_REPORT_REASONS

export const GALLERY_DELETE_REASONS = {
  rules: 'Regelverstoß',
  real: 'Echte Person oder echte Daten erkennbar',
  unfit: 'Unpassend',
  duplicate: 'Doppelt',
  other: 'Sonstiges',
} as const
export type GalleryDeleteReason = keyof typeof GALLERY_DELETE_REASONS

export const isReportReason = (v: unknown): v is GalleryReportReason => typeof v === 'string' && Object.hasOwn(GALLERY_REPORT_REASONS, v)
export const isDeleteReason = (v: unknown): v is GalleryDeleteReason => typeof v === 'string' && Object.hasOwn(GALLERY_DELETE_REASONS, v)

/* ── Woche ──────────────────────────────────────────────────────────────── */

/** Montag (Berlin) der Woche, in der `at` liegt */
export function galleryWeek(at: Date): IsoDate {
  const day = berlinDate(at)
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7
  return addDays(day, -dow) as IsoDate
}

/** Kalenderwoche nach ISO 8601 zu einem Montag */
export function isoWeekNo(monday: string): number {
  const d = new Date(`${monday}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 3) // Donnerstag derselben Woche
  const jan4 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4))
  return 1 + Math.round(((d.getTime() - jan4.getTime()) / 864e5 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7)
}

/** Wählbar in Woche `week`: hochgeladen in dieser oder der Vorwoche */
export function voteEligible(imageCreatedAt: Date, week: string): boolean {
  const w = galleryWeek(imageCreatedAt)
  return w === week || w === addDays(week, -7)
}

export interface VoteCount { imageId: number, votes: number, createdAt: Date }

/** Bild der Woche: meiste Stimmen, bei Gleichstand das früher hochgeladene, dann die kleinere ID */
export function weekWinner(counts: readonly VoteCount[]): VoteCount | null {
  let best: VoteCount | null = null
  for (const c of counts) {
    if (c.votes <= 0) continue
    if (!best || c.votes > best.votes || (c.votes === best.votes && (c.createdAt < best.createdAt || (+c.createdAt === +best.createdAt && c.imageId < best.imageId)))) best = c
  }
  return best
}

/* ── Zeitfenster ────────────────────────────────────────────────────────── */

export interface UploadWindowInput {
  status: string
  startsAt: Date
  endsAt: Date
  /** AAR veröffentlicht (finalizedAt), sonst null */
  aarAt: Date | null
}

export interface UploadWindow {
  /** Reiter sichtbar (ab Missionsbeginn, nicht bei Absage) */
  visible: boolean
  open: boolean
  /** Letzter Zeitpunkt zum Hochladen; null, solange kein AAR da ist */
  until: Date | null
  reason: string
}

const DAY = 864e5

export function uploadWindow(m: UploadWindowInput, settings: Pick<GallerySettings, 'uploadDays'>, now: Date): UploadWindow {
  if (m.status === 'cancelled') return { visible: false, open: false, until: null, reason: 'Die Mission ist abgesagt.' }
  if (!['published', 'ended'].includes(m.status)) return { visible: false, open: false, until: null, reason: 'Die Mission ist noch nicht veröffentlicht.' }
  if (now < m.startsAt) return { visible: false, open: false, until: null, reason: 'Bilder gibt es ab Missionsbeginn.' }
  const until = m.aarAt ? new Date(m.aarAt.getTime() + settings.uploadDays * DAY) : null
  if (until && now > until) return { visible: true, open: false, until, reason: `Hochladen ging bis ${settings.uploadDays} Tage nach dem AAR.` }
  return { visible: true, open: true, until, reason: '' }
}

/* ── Verkleinern (Browser) ──────────────────────────────────────────────── */

/** Zielgröße mit gleichem Seitenverhältnis, lange Seite höchstens `max` (nie vergrößern) */
export function fitSize(width: number, height: number, max: number): { width: number, height: number } {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const long = Math.max(w, h)
  if (long <= max) return { width: w, height: h }
  const f = max / long
  return { width: Math.max(1, Math.round(w * f)), height: Math.max(1, Math.round(h * f)) }
}

/** Status für Mitglieder: ausgeblendet sehen nur Moderatoren und der Uploader, Gelöschtes nur Moderatoren im Papierkorb */
export function galleryVisibleTo(status: 'visible' | 'hidden' | 'deleted', viewer: { isModerator: boolean, isUploader: boolean }): boolean {
  if (status === 'visible') return true
  if (status === 'hidden') return viewer.isModerator || viewer.isUploader
  return false
}

/** Nach einer neuen Meldung: ausblenden, wenn die Schwelle erreicht ist (nur aus „sichtbar“) */
export function statusAfterReport(status: 'visible' | 'hidden' | 'deleted', openReports: number, hideAt: number): 'visible' | 'hidden' | 'deleted' {
  return status === 'visible' && openReports >= hideAt ? 'hidden' : status
}
