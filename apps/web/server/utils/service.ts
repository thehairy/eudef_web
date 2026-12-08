import type { H3Event } from 'h3'
import { type Actor, ServiceError } from '../lib/member-admin'
import type { Auth, MemberAuth } from './auth'

/** Handelnde Person für Akteneinträge und Protokolle */
export function actorOf(auth: MemberAuth): Actor {
  return { id: auth.memberId, callsign: auth.card.callsign }
}

/**
 * Führt eine Server-Funktion aus und übersetzt fachliche Fehler in HTTP-Antworten.
 * `data.confirm` trägt Hinweise, die man mit einer Bestätigung übergehen kann (409).
 */
export async function runService<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  }
  catch (e) {
    if (e instanceof ServiceError) {
      throw createError({ statusCode: e.status, message: e.message, data: { message: e.message, confirm: e.confirm ?? null } })
    }
    throw e
  }
}

/** Numerische Pfad-ID oder 404 */
export function idParam(event: H3Event, name = 'id'): number {
  const id = Number(getRouterParam(event, name))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 404, statusMessage: 'Nicht gefunden' })
  return id
}

/** Superuser (06 Rechte) */
export async function requireSuperuser(event: H3Event): Promise<MemberAuth> {
  const auth = await requireMember(event)
  if (!auth.card.isSuperuser) throw createError({ statusCode: 403, statusMessage: 'Nur für Superuser' })
  return auth
}

/** Handelnde Person mit wirksamen Rechten (Missionen) */
export function viewerOf(auth: MemberAuth): Actor & { permissions: readonly string[], isSuperuser: boolean } {
  return { id: auth.memberId, callsign: auth.card.callsign, permissions: auth.permissions, isSuperuser: auth.card.isSuperuser }
}

/**
 * Entwicklerportal › 08: wer eine Ansicht als Mitglied startet oder beendet. Läuft eine Ansicht, ist das ihr Superuser
 * (getAuth hat ihn bei dieser Anfrage geprüft), sonst gilt requireSuperuser. Nur für die Endpunkte unter
 * /api/dev/view-as; alle anderen Superuser-Endpunkte sehen in der Ansicht das Mitglied und lehnen ab.
 */
export async function requireViewAsOperator(event: H3Event): Promise<{ auth: Auth, viewer: Actor }> {
  const auth = await requireAuth(event)
  if (auth.viewAs) return { auth, viewer: { id: auth.viewAs.viewerId, callsign: auth.viewAs.viewerCallsign, isSuperuser: true } }
  const su = await requireSuperuser(event)
  return { auth, viewer: { ...actorOf(su), isSuperuser: true } }
}
