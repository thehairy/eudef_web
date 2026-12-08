/*
 * Entwicklerportal › 08 Als Mitglied ansehen: Regeln ohne Datenbank. Ein Superuser sieht das Einsatzportal für höchstens
 * VIEW_AS_MINUTES Minuten genau so, wie ein Mitglied es sieht (dessen Rechte, Dashboard, Profil, Missionen), um Meldungen
 * wie „bei mir fehlt der Knopf“ nachzustellen. Die Ansicht hängt nur an der eigenen Sitzung des Superusers; die Sitzungen
 * des Mitglieds bleiben unberührt, und das Mitglied erfährt davon nichts (Entscheidung Produktverantwortung).
 * Nur lesen: Der Server lehnt in der Ansicht jede ändernde Anfrage ab, ausgenommen „Ansicht beenden“ (viewAsRequestKind).
 * Andere Superuser lassen sich nicht ansehen, Entlassene und Platzhalter-Akten auch nicht (sie haben kein Portal).
 */
import type { AccessState } from './access.ts'

/** Länge einer Ansicht; danach endet sie von selbst (der Server prüft das bei jeder Anfrage) */
export const VIEW_AS_MINUTES = 30
export const VIEW_AS_MS = VIEW_AS_MINUTES * 60_000
/** So viele Ansichten zeigt „Zuletzt angesehen“ */
export const VIEW_AS_RECENT = 12
/** Treffer der Personensuche */
export const VIEW_AS_SEARCH_LIMIT = 20

export interface ViewAsViewer {
  memberId: number | null
  state: AccessState
  isSuperuser: boolean
}

export interface ViewAsTarget {
  id: number
  kind: 'person' | 'placeholder'
  isSuperuser: boolean
  dischargedOn: string | null
}

export type ViewAsRefusal = 'no-superuser' | 'missing' | 'self' | 'superuser' | 'discharged' | 'placeholder'

export const VIEW_AS_REFUSAL_TEXT: Record<ViewAsRefusal, string> = {
  'no-superuser': 'Nur Superuser können das Portal als Mitglied ansehen.',
  'missing': 'Mitglied nicht gefunden.',
  'self': 'Dich selbst siehst du schon.',
  'superuser': 'Andere Superuser lassen sich nicht ansehen.',
  'discharged': 'Entlassene haben kein Portal mehr, das sich ansehen ließe.',
  'placeholder': 'Platzhalter-Akten haben kein Portal.',
}

/** Darf `viewer` das Portal als `target` ansehen? null = ja, sonst der Grund */
export function viewAsRefusal(viewer: ViewAsViewer, target: ViewAsTarget | null): ViewAsRefusal | null {
  if (viewer.state !== 'member' || viewer.memberId === null || !viewer.isSuperuser) return 'no-superuser'
  if (!target) return 'missing'
  if (target.id === viewer.memberId) return 'self'
  if (target.isSuperuser) return 'superuser'
  if (target.kind !== 'person') return 'placeholder'
  if (target.dischargedOn) return 'discharged'
  return null
}

/** Ende einer Ansicht, die jetzt beginnt */
export function viewAsUntil(start: Date): Date {
  return new Date(start.getTime() + VIEW_AS_MS)
}

/** Läuft die Ansicht noch? Abgelaufen ist sie ab dem Ablaufzeitpunkt selbst. */
export function viewAsActive(row: { expiresAt: Date, endedAt: Date | null }, now: Date): boolean {
  return row.endedAt === null && now.getTime() < row.expiresAt.getTime()
}

/** Restzeit in ganzen Minuten, aufgerundet („noch 27 min“); 0 = abgelaufen */
export function viewAsMinutesLeft(until: Date | string, now: Date): number {
  const ms = new Date(until).getTime() - now.getTime()
  return ms <= 0 ? 0 : Math.ceil(ms / 60_000)
}

/** Tatsächliches Ende fürs Protokoll: beendet, sonst der Ablauf, solange sie nicht mehr läuft; läuft sie noch, null */
export function viewAsEndOf(row: { expiresAt: Date, endedAt: Date | null }, now: Date): Date | null {
  if (row.endedAt) return row.endedAt.getTime() < row.expiresAt.getTime() ? row.endedAt : row.expiresAt
  return now.getTime() >= row.expiresAt.getTime() ? row.expiresAt : null
}

/** Dauer in ganzen Minuten (mindestens 1, sobald sie begonnen hat); läuft sie noch, bis jetzt */
export function viewAsDurationMin(row: { startedAt: Date, expiresAt: Date, endedAt: Date | null }, now: Date): number {
  const end = viewAsEndOf(row, now) ?? now
  const ms = Math.max(0, end.getTime() - row.startedAt.getTime())
  return Math.max(1, Math.round(ms / 60_000))
}

/**
 * Warum eine Ansicht endet: beendet (Knopf), abgelaufen (30 Minuten), ungueltig (Superuser-Recht weg, Mitglied jetzt
 * Superuser oder entlassen), ersetzt (neue Ansicht in derselben Sitzung)
 */
export type ViewAsEndReason = 'beendet' | 'abgelaufen' | 'ungueltig' | 'ersetzt'
export const VIEW_AS_END_TEXT: Record<ViewAsEndReason, string> = {
  beendet: 'beendet',
  abgelaufen: 'abgelaufen',
  ungueltig: 'abgebrochen',
  ersetzt: 'ersetzt',
}

/* ------------------------------------------------------------------ Was in der Ansicht durchgeht */

/** Der einzige ändernde Endpunkt, der in der Ansicht erlaubt ist */
export const VIEW_AS_END_PATH = '/api/dev/view-as/end'

/**
 * Lesende Anfragen (GET), die trotzdem etwas auslösen und deshalb in der Ansicht ganz gesperrt sind:
 * - /auth/…: Discord-Login und Rückkehr (neue Sitzung, alte widerrufen, Login-Protokoll)
 * - /api/account/skilltree/token: holt im Skilltree-LMS ein Zugangstoken für das Konto der Person, also eine Anmeldung
 *   in ihrem Namen bei einem anderen Dienst
 * Weitere GETs mit Nebenwirkung (Dashboard-Rückblick, Willkommensnachricht, Bingo-Karte) lesen in der Ansicht nur,
 * siehe server/lib/view-as.ts.
 */
export const VIEW_AS_BLOCKED_GET = ['/auth', '/api/account/skilltree/token'] as const

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** Pfad ohne Query, dekodiert, ohne doppelte und abschließende Schrägstriche (Groß-/Kleinschreibung bleibt) */
export function normalizeRequestPath(path: string): string {
  let p = path.split(/[?#]/, 1)[0] ?? ''
  try {
    p = decodeURIComponent(p)
  }
  catch {
    // kaputte Kodierung: so lassen, wie sie kam
  }
  p = p.replace(/\\/g, '/').replace(/\/{2,}/g, '/')
  if (!p.startsWith('/')) p = `/${p}`
  // nach dem Zusammenfassen höchstens ein Schrägstrich am Ende (ohne Regex: CodeQL ReDoS)
  return p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p
}

/**
 * Wie zählt eine Anfrage während der Ansicht? read = darf durch, write = wird abgelehnt, end = „Ansicht beenden“.
 * Alles außer GET, HEAD und OPTIONS ist schreibend, egal wohin; dazu die gesperrten GETs.
 */
export function viewAsRequestKind(method: string, path: string): 'read' | 'write' | 'end' {
  const m = method.toUpperCase()
  const p = normalizeRequestPath(path)
  if (m === 'POST' && p === VIEW_AS_END_PATH) return 'end'
  if (!SAFE_METHODS.has(m)) return 'write'
  const lower = p.toLowerCase()
  if (VIEW_AS_BLOCKED_GET.some(b => lower === b || lower.startsWith(`${b}/`))) return 'write'
  return 'read'
}

/** Meldung, wenn der Server in der Ansicht etwas ablehnt */
export function viewAsWriteMessage(callsign: string): string {
  return `Nur lesen: Du siehst das Portal als ${callsign}. In dieser Ansicht wird nichts gespeichert, gesendet oder als gelesen markiert.`
}
