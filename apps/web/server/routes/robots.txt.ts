/**
 * robots.txt: Gesperrt sind API und Login-Rücksprung, die nie in die Suche gehören. Ausnahme: öffentliche Daten und
 * Bilder der Landingpage und Gastansicht (/api/public/, /api/landing/images/), die Suchmaschinen zum Darstellen brauchen.
 * Portal, Entwicklerportal und Login bleiben absichtlich erlaubt: Sie tragen `X-Robots-Tag: noindex` (routeRules in
 * nuxt.config.ts), und das liest eine Suchmaschine nur, wenn sie die Seite abrufen darf. Gesperrt, aber verlinkt,
 * erschiene /portal sonst als Treffer ohne Beschreibung.
 */
const ROBOTS_ALLOW = ['/', '/api/public/', '/api/landing/images/'] as const
const ROBOTS_DISALLOW = ['/api/', '/auth/'] as const

export default defineEventHandler((event) => {
  setHeader(event, 'content-type', 'text/plain; charset=utf-8')
  setHeader(event, 'cache-control', 'public, max-age=3600')
  return [
    'User-agent: *',
    ...ROBOTS_ALLOW.map(p => `Allow: ${p}`),
    ...ROBOTS_DISALLOW.map(p => `Disallow: ${p}`),
    '',
    `Sitemap: ${siteOrigin(event)}/sitemap.xml`,
    '',
  ].join('\n')
})
