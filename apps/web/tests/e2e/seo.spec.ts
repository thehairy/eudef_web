import { expect, test } from '@playwright/test'
import { seedFlowMission } from './support/flow-seed.ts'
import { variantOf } from './support/fixtures.ts'
import { hasDb } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * SEO: robots.txt, sitemap.xml, Meta-Angaben und strukturierte Daten der öffentlichen Seiten,
 * `X-Robots-Tag: noindex` für alles hinter dem Login.
 */

test.describe('SEO', () => {
  test('robots.txt sperrt API und nennt die Sitemap', async ({ request }) => {
    const res = await request.get('/robots.txt')
    expect(res.status()).toBe(200)
    const body = await res.text()
    expect(body).toContain('Disallow: /api/')
    expect(body).toContain('Allow: /api/public/')
    // Portal bleibt abrufbar, damit Suchmaschinen das noindex lesen
    expect(body).not.toContain('Disallow: /portal')
    expect(body).toMatch(/^Sitemap: https?:\/\/.+\/sitemap\.xml$/m)
  })

  test('sitemap.xml enthält die öffentlichen Seiten', async ({ request }) => {
    const res = await request.get('/sitemap.xml')
    expect(res.status()).toBe(200)
    expect(res.headers()['content-type']).toContain('application/xml')
    const body = await res.text()
    for (const path of ['/</loc>', '/status</loc>']) expect(body).toContain(path)
    for (const path of ['/portal', '/impressum', '/datenschutz']) expect(body).not.toContain(path)
  })

  test('Landingpage hat Titel, Beschreibung, Vorschaubild, kanonische Adresse und Organisation', async ({ request }) => {
    const html = await (await request.get('/?utm_source=test')).text()
    expect(html).toMatch(/<title>[^<]*Arma 3[^<]*<\/title>/)
    expect(html).toMatch(/<meta name="description" content="[^"]{50,}"/)
    expect(html).toMatch(/<link rel="canonical" href="https?:\/\/[^"]+\/">/)
    expect(html).toMatch(/<meta property="og:image" content="https?:\/\/[^"]+\/img\/og\/eudef-og\.jpg">/)
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">')
    const ld = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)
    expect(ld).not.toBeNull()
    const data = JSON.parse(ld![1]!)
    expect(data['@graph'].map((x: { '@type': string }) => x['@type'])).toEqual(['Organization', 'WebSite'])
    const img = await request.get('/img/og/eudef-og.jpg')
    expect(img.status()).toBe(200)
  })

  test('Bilder der Landingpage haben einen Alternativtext', async ({ request }) => {
    const html = await (await request.get('/')).text()
    const imgs = html.match(/<img\b[^>]*>/g) ?? []
    expect(imgs.length).toBeGreaterThan(0)
    // SEO-Prüfwerkzeuge werten alt="" als fehlend
    for (const img of imgs) expect(img, img).toMatch(/\salt="[^"]+"/)
  })

  test('Impressum und Datenschutz tragen noindex', async ({ request }) => {
    for (const path of ['/impressum', '/datenschutz']) {
      const html = await (await request.get(path)).text()
      expect(html, path).toContain('<meta name="robots" content="noindex, follow">')
    }
    expect(await (await request.get('/')).text()).not.toContain('name="robots"')
  })

  test('Portal, Login und Entwicklerportal tragen noindex', async ({ request }) => {
    for (const path of ['/portal', '/portal/missionen', '/login', '/entwickler']) {
      const res = await request.get(path, { maxRedirects: 0 })
      expect(res.headers()['x-robots-tag'], path).toContain('noindex')
    }
    const home = await request.get('/')
    expect(home.headers()['x-robots-tag']).toBeUndefined()
  })

  test.describe('mit Datenbank', () => {
    test.skip(!hasDb, 'braucht DATABASE_URL')

    test('Gastansicht: kanonische Adresse und Event als strukturierte Daten', async ({ request }, info) => {
      const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
      let id: number
      try {
        id = (await seedFlowMission(db, variantOf(info.project.name), 'SEO-Einsatz')).id
      }
      finally {
        await pool.end()
      }
      const html = await (await request.get(`/einsatz/${id}`)).text()
      expect(html).toMatch(new RegExp(`<link rel="canonical" href="https?://[^"]+/einsatz/${id}">`))
      const ld = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)
      expect(ld).not.toBeNull()
      const event = JSON.parse(ld![1]!)
      expect(event['@type']).toBe('Event')
      expect(event.eventAttendanceMode).toBe('https://schema.org/OnlineEventAttendanceMode')
      expect(event.location.url).toMatch(new RegExp(`/einsatz/${id}$`))
    })
  })
})
