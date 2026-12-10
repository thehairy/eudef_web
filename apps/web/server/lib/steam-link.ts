/**
 * Steam-Verknüpfung im Konto (Punkteshop, Paket 1). Gespeichert wird nur die SteamID64 in `external_identity`
 * (provider 'steam'); die Eindeutigkeit in beide Richtungen sichern deren Unique-Indizes. Rang und Rang_Zahl in der
 * Arma-DB setzt der Arsenal-Abgleich (lib/arma-sync.ts) nach dem Stand hier: neue SteamID bekommt den Rang, eine
 * abgelöste fällt auf 0, ihre Spieler-Items ziehen um.
 * Die Steam-Anmeldung selbst (OpenID 2.0) steckt in routes/auth/steam*, die Regeln in @eudef/domain steam.ts.
 */
import { and, eq, schema as s } from '@eudef/db'
import { checkAuthenticationBody, isSteamId64, isValidAssertion, STEAM_OPENID_ENDPOINT } from '@eudef/domain'
import { ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export interface SteamLinkView {
  steamId: string
  since: Date
}

/** Eigene Verknüpfung (oder null) */
export async function mySteam(db: Db, memberId: number): Promise<SteamLinkView | null> {
  const [link] = await db.select({ steamId: s.externalIdentity.externalId, since: s.externalIdentity.linkedAt }).from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'steam')))
  return link ?? null
}

/** SteamIDs der Mitglieder, z. B. für Arsenal und Shop */
export async function steamIdOf(db: Db, memberId: number): Promise<string | null> {
  return (await mySteam(db, memberId))?.steamId ?? null
}

/**
 * Verknüpfen nach bestätigter Steam-Anmeldung. Gehört die SteamID schon einer anderen Akte: abgelehnt (409).
 * Ein anderes eigenes Steam-Konto wird ersetzt. Liefert, ob sich etwas geändert hat.
 */
export async function linkSteam(db: Db, memberId: number, steamId: string, now = new Date()): Promise<{ changed: boolean, replaced: string | null }> {
  if (!isSteamId64(steamId)) throw new ServiceError('Steam hat keine gültige SteamID geliefert.', 400)
  return db.transaction(async (tx) => {
    const [other] = await tx.select({ memberId: s.externalIdentity.memberId }).from(s.externalIdentity)
      .where(and(eq(s.externalIdentity.provider, 'steam'), eq(s.externalIdentity.externalId, steamId))).for('update')
    if (other && other.memberId !== memberId) throw new ServiceError('Dieses Steam-Konto ist schon mit einem anderen Mitglied verknüpft. Melde dich bei der Verwaltung, falls das nicht stimmt.', 409)
    if (other) return { changed: false, replaced: null }
    const [old] = await tx.select({ id: s.externalIdentity.id, steamId: s.externalIdentity.externalId }).from(s.externalIdentity)
      .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'steam'))).for('update')
    if (old) await tx.delete(s.externalIdentity).where(eq(s.externalIdentity.id, old.id))
    await tx.insert(s.externalIdentity).values({ memberId, provider: 'steam', externalId: steamId, displayName: '', via: 'Steam-Anmeldung', linkedAt: now, confirmedAt: now })
    await tx.insert(s.auditLog).values({ actorId: memberId, action: old ? 'steam.relink' : 'steam.link', entity: 'member', entityId: String(memberId), data: { steamId, ...(old ? { previous: old.steamId } : {}) } })
    return { changed: true, replaced: old?.steamId ?? null }
  })
}

/** Verknüpfung lösen (selbst); der Abgleich setzt Rang und Rang_Zahl dieser SteamID in der Arma-DB auf leer und 0 */
export async function unlinkSteam(db: Db, actorId: number, memberId: number): Promise<{ removed: boolean }> {
  const [link] = await db.select().from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'steam')))
  if (!link) return { removed: false }
  await db.delete(s.externalIdentity).where(eq(s.externalIdentity.id, link.id))
  await db.insert(s.auditLog).values({ actorId, action: 'steam.unlink', entity: 'member', entityId: String(memberId), data: { steamId: link.externalId } })
  return { removed: true }
}

export type SteamFetch = (url: string, init: { method: 'POST', body: URLSearchParams, headers: Record<string, string>, signal: AbortSignal }) => Promise<{ ok: boolean, status: number, text: () => Promise<string> }>

/** Lässt Steam die Rückkehr bestätigen (check_authentication); true nur bei is_valid:true */
export async function confirmWithSteam(params: Record<string, string>, endpoint = STEAM_OPENID_ENDPOINT, doFetch: SteamFetch = fetch as unknown as SteamFetch): Promise<boolean> {
  const res = await doFetch(endpoint, {
    method: 'POST',
    body: checkAuthenticationBody(params),
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'accept': 'text/plain' },
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`Steam antwortet mit ${res.status}`)
  return isValidAssertion(await res.text())
}
