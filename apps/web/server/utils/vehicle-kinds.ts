import type { H3Event } from 'h3'

/** Schlüssel der Fahrzeugart aus der Adresse (404 bei ungültiger Form) */
export function kindParam(event: H3Event): string {
  const k = getRouterParam(event, 'key') ?? ''
  if (!/^[a-z0-9][a-z0-9-]{0,15}$/.test(k)) throw createError({ statusCode: 404, statusMessage: 'Fahrzeugart nicht gefunden' })
  return k
}
