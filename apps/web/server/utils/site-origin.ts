import type { H3Event } from 'h3'

/**
 * Öffentliche Adresse des Portals ohne Schrägstrich am Ende: NUXT_PUBLIC_SITE_URL, sonst die Adresse der Anfrage.
 * Für robots.txt, sitemap.xml und kanonische Links (SEO), damit Suchmaschinen nur eine Domain sehen.
 */
export function siteOrigin(event: H3Event): string {
  const configured = String(useRuntimeConfig().public.siteUrl ?? '').trim()
  if (configured) {
    try {
      return new URL(configured).origin
    }
    catch {
      /* ungültige Angabe: Adresse der Anfrage */
    }
  }
  return getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin
}
