import { describe, expect, it } from 'vitest'
import {
  defaultLandingPage, LANDING_BLOCK_TYPES, LANDING_BLOCKS, LANDING_MAX_BLOCKS, landingFields, landingImageIds, landingIssues, landingSpec, newLandingBlock,
  normalizeLandingBackground, normalizeLandingPage, parseLandingOffset, safeLandingHref, visibleLandingBlocks, youtubeId, type LandingPage,
} from '../src/landing.ts'

const TODAY = '2026-12-06'
const page = (): LandingPage => defaultLandingPage()
const seq = () => {
  let n = 0
  return () => ((n++ * 7919) % 1000) / 1000
}

describe('Startstand', () => {
  it('entspricht der bisherigen Landingpage und hat keine Fehler', () => {
    const p = page()
    expect(p.blocks.map(b => b.type)).toEqual(['hero', 'facts', 'missions', 'cards', 'modset'])
    expect(p.blocks.map(b => b.id)).toEqual(['top', 'fakten', 'einsaetze', 'ueber', 'technik'])
    expect(landingIssues(p, TODAY)).toEqual([])
    expect(normalizeLandingPage(p)).toEqual(p)
  })

  it('jede Bausteinart lässt sich neu anlegen und hat gültige Varianten', () => {
    for (const type of LANDING_BLOCK_TYPES) {
      const b = newLandingBlock(type, [], seq())
      expect(b.variant).toBe(LANDING_BLOCKS[type].variants[0].key)
      expect(b.items.length).toBe(landingSpec(type).list?.min ?? 0)
    }
  })
})

describe('normalizeLandingBackground', () => {
  it('ergänzt „Ohne“ für ältere Stände ohne Hintergrund', () => {
    expect(normalizeLandingPage({ blocks: page().blocks }).bg).toEqual({ fx: 'none', k: 2, reveal: false, glass: false })
  })
  it('behält gültige Werte und verwirft unbekannte', () => {
    expect(normalizeLandingBackground({ fx: 'topo', k: 3, reveal: true, glass: true })).toEqual({ fx: 'topo', k: 3, reveal: true, glass: true })
    expect(normalizeLandingBackground({ fx: 'video', k: 9, reveal: 'ja', glass: 1 })).toEqual({ fx: 'none', k: 2, reveal: false, glass: false })
  })
  it('bleibt beim Speichern erhalten', () => {
    const p = { ...page(), bg: { fx: 'sterne' as const, k: 1 as const, reveal: true, glass: false } }
    expect(normalizeLandingPage(p).bg).toEqual(p.bg)
  })
})

describe('normalizeLandingPage', () => {
  it('setzt den Kopfbereich genau einmal nach oben und immer sichtbar', () => {
    const p = page()
    const hero = { ...p.blocks[0]!, on: false, aud: 'member', to: '2020-01-01' }
    const out = normalizeLandingPage({ blocks: [p.blocks[3], hero, { ...hero, id: 'zweiter' }] })
    expect(out.blocks.map(b => b.type)).toEqual(['hero', 'cards'])
    expect(out.blocks[0]).toMatchObject({ on: true, aud: 'all', from: '', to: '' })
  })

  it('ergänzt einen fehlenden Kopfbereich aus dem Startstand', () => {
    expect(normalizeLandingPage({ blocks: [] }).blocks.map(b => b.type)).toEqual(['hero'])
    expect(normalizeLandingPage('kaputt').blocks).toHaveLength(1)
  })

  it('verwirft unbekannte Bausteine, Felder und doppelte Live-Bausteine', () => {
    const p = page()
    const out = normalizeLandingPage({ blocks: [...p.blocks, { type: 'html', f: { html: '<script>' } }, { ...p.blocks[2], id: 'nochmal' }] })
    expect(out.blocks.filter(b => b.type === 'missions')).toHaveLength(1)
    expect(out.blocks.some(b => (b.type as string) === 'html')).toBe(false)
    const withExtra = normalizeLandingPage({ blocks: [{ ...p.blocks[0], f: { ...p.blocks[0]!.f, style: 'color:red' } }] })
    expect(withExtra.blocks[0]!.f).not.toHaveProperty('style')
  })

  it('kürzt Texte und Listen auf ihre Grenzen, Varianten und Datumswerte nur gültig', () => {
    const p = page()
    const cards = { ...p.blocks[3]!, variant: 'regenbogen', from: 'morgen', f: { eyebrow: 'x'.repeat(500), title: 'Titel' }, items: Array.from({ length: 30 }, () => ({ title: 'T', text: 'y'.repeat(999), icon: 'einhorn' })) }
    const out = normalizeLandingPage({ blocks: [p.blocks[0], cards] }).blocks[1]!
    expect(out.variant).toBe('raster')
    expect(out.from).toBe('')
    expect(out.f.eyebrow).toHaveLength(50)
    expect(out.items).toHaveLength(8)
    expect(out.items[0]!.text).toHaveLength(260)
    expect(out.items[0]!.icon).toBe('')
  })

  it('höchstens 20 Bausteine, eindeutige Sprungmarken', () => {
    const p = page()
    const many = Array.from({ length: 40 }, () => ({ ...p.blocks[3], id: 'gleich' }))
    const out = normalizeLandingPage({ blocks: [p.blocks[0], ...many] })
    expect(out.blocks).toHaveLength(LANDING_MAX_BLOCKS)
    expect(new Set(out.blocks.map(b => b.id)).size).toBe(LANDING_MAX_BLOCKS)
  })

  it('Bild-Felder nur als Zahl, Anzahl begrenzt', () => {
    const p = page()
    const hero = { ...p.blocks[0]!, variant: 'bild', f: { ...p.blocks[0]!.f, img: '../../etc/passwd' } }
    const miss = { ...p.blocks[2]!, f: { ...p.blocks[2]!.f, count: '99' } }
    const out = normalizeLandingPage({ blocks: [hero, miss] })
    expect(out.blocks[0]!.f.img).toBe('')
    expect(out.blocks[1]!.f.count).toBe('6')
  })
})

describe('landingIssues', () => {
  it('meldet Pflichtfelder, Mindestzahl und Links als Fehler', () => {
    const p = page()
    p.blocks[0]!.variant = 'bild'
    p.blocks[3]!.items = p.blocks[3]!.items.slice(0, 1)
    p.blocks[3]!.items[0]!.href = 'javascript:alert(1)'
    const issues = landingIssues(p, TODAY)
    const errors = issues.filter(i => i.level === 'error').map(i => i.text)
    expect(errors).toContain('European Defence Force: Bild fehlt.')
    expect(errors).toContain('European Defence Force: Alternativtext fehlt.')
    expect(errors).toContain('Unser Konzept: mindestens 2 Karten nötig, da sind 1.')
    expect(errors.some(t => t.includes('kein erlaubter Link'))).toBe(true)
  })

  it('Video nur von YouTube', () => {
    const p = page()
    const v = newLandingBlock('video', p.blocks.map(b => b.id), seq())
    v.f.url = 'https://example.org/video.mp4'
    p.blocks.push(v)
    expect(landingIssues(p, TODAY).some(i => i.level === 'error' && i.text.includes('YouTube'))).toBe(true)
    v.f.url = 'https://youtu.be/dQw4w9WgXcQ'
    expect(landingIssues(p, TODAY)).toEqual([])
  })

  it('Hinweise: abgelaufen, Platzhalter, zwei Aufrufe hintereinander, zu viele Menüpunkte', () => {
    const p = page()
    const ids = () => p.blocks.map(b => b.id)
    const notice = newLandingBlock('notice', ids(), seq())
    notice.f.text = 'Serverumzug'
    notice.to = '2026-11-30'
    p.blocks.push(notice)
    const cta1 = newLandingBlock('cta', ids(), seq())
    cta1.f.title = 'Komm vorbei [DATUM]'
    p.blocks.push(cta1)
    const cta2 = newLandingBlock('cta', ids(), () => 0.5)
    cta2.f.title = 'Noch ein Aufruf'
    p.blocks.push(cta2)
    for (const b of p.blocks.slice(1)) b.menu = `Punkt ${b.id}`
    const warns = landingIssues(p, TODAY).filter(i => i.level === 'warn').map(i => i.text)
    expect(warns).toContain('Hinweis-Banner: Zeitraum ist abgelaufen, der Baustein wird nicht mehr gezeigt.')
    expect(warns.some(t => t.includes('Platzhalter'))).toBe(true)
    expect(warns).toContain('Komm vorbei [DATUM]: zwei Aufruf-Banner direkt hintereinander.')
    expect(warns.some(t => t.startsWith('Menü: 6 Einträge'))).toBe(true)
    expect(landingIssues(p, TODAY).some(i => i.level === 'error')).toBe(false)
  })

  it('„ab“ nach „bis“ ist ein Fehler', () => {
    const p = page()
    p.blocks[3]!.from = '2026-12-10'
    p.blocks[3]!.to = '2026-12-01'
    expect(landingIssues(p, TODAY).filter(i => i.level === 'error')).toHaveLength(1)
  })
})

describe('Sichtbarkeit', () => {
  it('filtert nach an/aus, Zeitraum und Zielgruppe', () => {
    const p = page()
    p.blocks[2]!.aud = 'guest'
    p.blocks[3]!.aud = 'member'
    p.blocks[4]!.from = '2026-12-07'
    p.blocks[1]!.on = false
    expect(visibleLandingBlocks(p, { member: false, today: TODAY }).map(b => b.id)).toEqual(['top', 'einsaetze'])
    expect(visibleLandingBlocks(p, { member: true, today: TODAY }).map(b => b.id)).toEqual(['top', 'ueber'])
    expect(visibleLandingBlocks(p, { member: true, today: '2026-12-07' }).map(b => b.id)).toEqual(['top', 'ueber', 'technik'])
  })
})

describe('Hilfen', () => {
  it('safeLandingHref', () => {
    expect(safeLandingHref('https://example.org/a?b=1')).toBe('https://example.org/a?b=1')
    expect(safeLandingHref('/portal/lexikon')).toBe('/portal/lexikon')
    expect(safeLandingHref('#einsaetze')).toBe('#einsaetze')
    expect(safeLandingHref('http://example.org')).toBeNull()
    expect(safeLandingHref('//evil.example')).toBeNull()
    expect(safeLandingHref('javascript:alert(1)')).toBeNull()
    expect(safeLandingHref('https://user:pw@example.org')).toBeNull()
  })

  it('youtubeId', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10')).toBe('dQw4w9WgXcQ')
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(youtubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(youtubeId('http://youtu.be/dQw4w9WgXcQ')).toBeNull()
    expect(youtubeId('https://vimeo.com/123456')).toBeNull()
  })

  it('landingImageIds sammelt Bilder aus Feldern und Listen', () => {
    const p = page()
    p.blocks[0]!.f.img = '7'
    const g = newLandingBlock('gallery', [], seq())
    g.items = [{ img: '8', alt: 'a' }, { img: '7', alt: 'b' }]
    p.blocks.push(g)
    expect(landingImageIds(p).sort()).toEqual([7, 8])
  })
})

describe('Galerie als Diashow', () => {
  it('Bildwechsel nur in der Diashow, Standard 6 Sekunden, Unsinn fällt auf den Standard', () => {
    const g = newLandingBlock('gallery', [], seq())
    expect(g.f.interval).toBe('6')
    expect(g.f.format).toBe('breit')
    g.variant = 'diashow'
    g.items = [{ img: '8', alt: 'a' }, { img: '9', alt: 'b' }]
    const hero = page().blocks[0]!
    const keep = normalizeLandingPage({ blocks: [hero, { ...g, f: { ...g.f, interval: '12' } }] }).blocks[1]!
    expect(keep.variant).toBe('diashow')
    expect(keep.f.interval).toBe('12')
    expect(normalizeLandingPage({ blocks: [hero, { ...g, f: { format: '16x9' } }] }).blocks[1]!.f.format).toBe('16x9')
    expect(normalizeLandingPage({ blocks: [hero, { ...g, f: { format: 'quer' } }] }).blocks[1]!.f.format).toBe('breit')
    expect(normalizeLandingPage({ blocks: [hero, { ...g, f: { interval: '1' } }] }).blocks[1]!.f.interval).toBe('6')
    expect(landingFields(g).map(x => x.key)).toContain('interval')
    expect(landingFields({ type: 'gallery', variant: 'raster' }).map(x => x.key)).not.toContain('interval')
    expect(landingIssues({ ...page(), blocks: [hero, g] }, TODAY)).toEqual([])
  })
})

describe('Gastansicht: Ablauf des Abends und Rufnamen', () => {
  it('Zeitpunkte relativ zu Beginn oder Ende', () => {
    expect(parseLandingOffset('-30')).toEqual({ anchor: 'start', minutes: -30 })
    expect(parseLandingOffset('0')).toEqual({ anchor: 'start', minutes: 0 })
    expect(parseLandingOffset('+15')).toEqual({ anchor: 'start', minutes: 15 })
    expect(parseLandingOffset('Ende')).toEqual({ anchor: 'end', minutes: 0 })
    expect(parseLandingOffset('ende + 10')).toEqual({ anchor: 'end', minutes: 10 })
    for (const bad of ['', '19:00', 'bald', '-900', 'Ende10x']) expect(parseLandingOffset(bad)).toBeNull()
  })

  it('Standard: Rufnamen an, Joinen 30 Minuten vor Beginn, Briefing zum Beginn', () => {
    const b = page().blocks.find(x => x.type === 'missions')!
    expect(b.f.names).toBe('an')
    expect(b.items.slice(0, 2)).toEqual([
      expect.objectContaining({ at: '-30', title: 'Joinen' }),
      expect.objectContaining({ at: '0', title: 'Briefing' }),
    ])
  })

  it('Auswahl nur mit erlaubtem Wert, unbekannter Zeitpunkt ist ein Fehler', () => {
    const p = page()
    const b = p.blocks.find(x => x.type === 'missions')!
    b.f.names = 'vielleicht'
    expect(normalizeLandingPage(p).blocks.find(x => x.type === 'missions')!.f.names).toBe('an')
    b.f.names = 'aus'
    b.items[0]!.at = 'gleich'
    const n = normalizeLandingPage(p)
    expect(n.blocks.find(x => x.type === 'missions')!.f.names).toBe('aus')
    expect(landingIssues(n, TODAY).filter(i => i.level === 'error').map(i => i.text).join()).toMatch(/Zeitpunkt \(Nr\. 1\) „gleich“/)
  })

  it('alte Seiten ohne Ablauf bleiben gültig', () => {
    const p = page()
    const b = p.blocks.find(x => x.type === 'missions')!
    b.items = []
    delete (b.f as Record<string, string | undefined>).names
    const n = normalizeLandingPage(p)
    expect(n.blocks.find(x => x.type === 'missions')!.items).toEqual([])
    expect(landingIssues(n, TODAY)).toEqual([])
  })
})
