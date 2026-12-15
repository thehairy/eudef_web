import type { H3Event } from 'h3'
import { featureEnabled } from '../lib/feature-flags'

/** Fahrzeugarten pflegen: Recht „Katalog bearbeiten“ und Schalter catalog.vehicle-kinds; gibt den Akteur zurück */
export async function requireVehicleKindEdit(event: H3Event) {
  const auth = await requirePermission(event, 'catalog.edit')
  if (!await featureEnabled(useDb(), 'catalog.vehicle-kinds', { id: auth.memberId, isSuperuser: auth.card.isSuperuser })) throw createError({ statusCode: 404, statusMessage: 'Nicht gefunden' })
  return actorOf(auth)
}

export function kindParam(event: H3Event): string {
  const k = getRouterParam(event, 'key') ?? ''
  if (!/^[a-z0-9][a-z0-9-]{0,15}$/.test(k)) throw createError({ statusCode: 404, statusMessage: 'Fahrzeugart nicht gefunden' })
  return k
}
