import type { H3Event } from 'h3'
import type { MemberAuth } from './auth'
import { featureEnabled } from '../lib/feature-flags'

/**
 * Fahrzeugarten pflegen: nach requirePermission(event, 'catalog.edit') zusätzlich Schalter catalog.vehicle-kinds;
 * gibt den Akteur zurück
 */
export async function vehicleKindActor(auth: MemberAuth) {
  if (!await featureEnabled(useDb(), 'catalog.vehicle-kinds', { id: auth.memberId, isSuperuser: auth.card.isSuperuser })) throw createError({ statusCode: 404, statusMessage: 'Nicht gefunden' })
  return actorOf(auth)
}

export function kindParam(event: H3Event): string {
  const k = getRouterParam(event, 'key') ?? ''
  if (!/^[a-z0-9][a-z0-9-]{0,15}$/.test(k)) throw createError({ statusCode: 404, statusMessage: 'Fahrzeugart nicht gefunden' })
  return k
}
