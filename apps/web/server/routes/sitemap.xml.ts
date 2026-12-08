import { desc, eq, schema as s } from '@eudef/db'

/**
 * sitemap.xml mit den öffentlichen Seiten und der Gastansicht jeder veröffentlichten Mission (/einsatz/<id>).
 * Ohne Datenbank nur die festen Seiten.
 */
const STATIC_PAGES = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/status', changefreq: 'hourly', priority: '0.5' },
  { path: '/impressum', changefreq: 'yearly', priority: '0.2' },
  { path: '/datenschutz', changefreq: 'yearly', priority: '0.2' },
]
/** Ältere Einsätze bringen Suchenden wenig; die Liste bleibt so klein */
const MISSION_LIMIT = 300

const xml = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Veröffentlichte Missionen, eine Stunde zwischengespeichert (die Domain kommt je Anfrage dazu) */
const publishedMissions = defineCachedFunction(() => useDb().select({ id: s.mission.id, startsAt: s.mission.startsAt })
  .from(s.mission)
  .where(eq(s.mission.status, 'published'))
  .orderBy(desc(s.mission.startsAt))
  .limit(MISSION_LIMIT), { maxAge: 3600, name: 'sitemap-missions' })

export default defineEventHandler(async (event) => {
  const origin = siteOrigin(event)
  // Fehler werden nicht zwischengespeichert: Ohne Datenbank nur die festen Seiten, beim nächsten Abruf neu versuchen
  const missions = await publishedMissions().catch((error) => {
    console.error('[sitemap]', error)
    return []
  })
  const urls = [
    ...STATIC_PAGES.map(p => `<url><loc>${xml(origin + p.path)}</loc><changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`),
    ...missions.map(m => `<url><loc>${xml(`${origin}/einsatz/${m.id}`)}</loc><lastmod>${new Date(m.startsAt).toISOString().slice(0, 10)}</lastmod><priority>0.6</priority></url>`),
  ]
  setHeader(event, 'content-type', 'application/xml; charset=utf-8')
  setHeader(event, 'cache-control', 'public, max-age=3600')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
})
