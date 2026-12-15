/**
 * Zugang zum Portal nach dem Discord-Login (Funktionsdokumentation „Zugang & Konto“).
 * Reine Regel: Der Server sammelt die Fakten, diese Funktion entscheidet, was die Person sieht.
 */

export type AccessState
  /** Akte bestätigt, nicht entlassen, Mitglieder-Rolle vorhanden: volles Portal */
  = | 'member'
  /** Entlassen: Seite „Zugang gesperrt“, erreichbar bleibt nur die Kontoseite */
    | 'discharged'
  /** Akte bestätigt, aber auf Discord (noch) ohne Mitglieder-Rolle: nur „Profil nicht freigeschaltet“ */
    | 'locked'
  /** Die Verwaltung hat dieses Discord-Konto einer Akte zugeordnet, die Person hat noch nicht bestätigt: „Bist du das?“ */
    | 'confirm'
  /** Zuordnung zu einer Akte angefragt, Verwaltung prüft: Profil „nicht freigeschaltet“ mit Hinweis */
    | 'claim_pending'
  /** Profil angelegt („Ich bin neu“), keine Akte: Profil „nicht freigeschaltet“ */
    | 'guest'
  /** Erste Anmeldung ohne Akte: „Ich bin neu“ oder „Ich bin schon Mitglied“ */
    | 'new'

export interface AccessFacts {
  /** Mitglied, dessen Akte mit diesem Discord-Konto bestätigt verbunden ist */
  member: { dischargedOn: string | null } | null
  /** Eine Akte trägt diese Discord-ID, aber unbestätigt */
  pendingMatch: boolean
  openClaim: boolean
  profileCreated: boolean
  /** Mitglieder-Rolle auf dem EUDEF-Discord (oder Rollenprüfung nicht eingerichtet) */
  unlocked: boolean
}

export function resolveAccess(facts: AccessFacts): AccessState {
  if (facts.member) {
    // Entlassung sperrt sofort, egal welche Rollen auf Discord noch hängen.
    if (facts.member.dischargedOn) return 'discharged'
    return facts.unlocked ? 'member' : 'locked'
  }
  if (facts.pendingMatch) return 'confirm'
  if (facts.openClaim) return 'claim_pending'
  if (facts.profileCreated) return 'guest'
  return 'new'
}

/** Wohin eine Person mit diesem Zustand gehört, wenn sie das Portal aufruft. */
export function accessHome(state: AccessState): string {
  switch (state) {
    case 'member': return '/portal'
    case 'discharged': return '/portal/gesperrt'
    case 'locked':
    case 'claim_pending':
    case 'guest': return '/portal/freischaltung'
    case 'confirm':
    case 'new': return '/login'
  }
}

/** Schrägstriche am Ende entfernen, ohne Regex (kein Rückverfolgen bei langen Pfaden aus der Anfrage) */
export function trimTrailingSlashes(s: string): string {
  let end = s.length
  while (end > 0 && s[end - 1] === '/') end--
  return s.slice(0, end)
}

/**
 * Darf eine Person mit diesem Zustand die Portalseite `path` öffnen?
 * Entlassene erreichen ihre Kontoseite („Meine Daten & Löschung“), sonst nur die Sperrseite.
 */
export function canOpenPortalPath(state: AccessState, path: string): boolean {
  const p = trimTrailingSlashes(path) || '/'
  switch (state) {
    case 'member': return p !== '/portal/gesperrt' && p !== '/portal/freischaltung'
    case 'discharged': return p === '/portal/gesperrt' || p === '/portal/konto'
    case 'locked':
    case 'claim_pending':
    case 'guest': return p === '/portal/freischaltung'
    case 'confirm':
    case 'new': return false
  }
}

/** Nur relative Pfade innerhalb der Seite als Rücksprung nach dem Login (kein offener Redirect). */
export function safeRedirectPath(value: unknown, fallback = '/portal'): string {
  if (typeof value !== 'string') return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback
  if (/[\r\n]/.test(value)) return fallback
  return value
}
