/**
 * Vorschaubild der Lagekarte: Abruf bei PLANOPS mit erfundener Karte, Zwischenspeicher, Prüfung auf echtes Bild
 * und verständliche Fehler. Ohne Netz: der Abruf ist ersetzt.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { clearPreviewCache, type Fetcher, planopsPreview, PREVIEW_TTL_MS } from '../../server/lib/tacmap-preview.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'

const PNG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3])
const REF = { id: 4711, token: 'abcDEF123' }

function fake(body: Buffer | string, status = 200) {
  const calls: string[] = []
  const f: Fetcher = async (url) => {
    calls.push(url)
    return new Response(typeof body === 'string' ? body : new Uint8Array(body), { status })
  }
  return { f, calls }
}

describe('Vorschaubild der Lagekarte', () => {
  beforeEach(() => clearPreviewCache())

  it('holt das Bild einmal und liefert es danach aus dem Speicher', async () => {
    const { f, calls } = fake(PNG)
    const a = await planopsPreview(REF, null, { fetcher: f, now: 1000 })
    expect(a.mime).toBe('image/png')
    expect(calls).toEqual(['https://maps.plan-ops.fr/ViewMap/4711/Preview/1024?t=abcDEF123'])
    await planopsPreview(REF, null, { fetcher: f })
    expect(calls).toHaveLength(1)
    await planopsPreview(REF, 2, { fetcher: f })
    expect(calls[1]).toBe('https://maps.plan-ops.fr/ViewMap/4711/Preview/1024?t=abcDEF123&phase=2')
  })

  it('holt neu nach Ablauf oder auf Wunsch', async () => {
    const { f, calls } = fake(PNG)
    const first = await planopsPreview(REF, null, { fetcher: f })
    await planopsPreview(REF, null, { fetcher: f, now: first.at + PREVIEW_TTL_MS + 1 })
    await planopsPreview(REF, null, { fetcher: f, refresh: true })
    expect(calls).toHaveLength(3)
  })

  it('teilt gleichzeitige Abrufe', async () => {
    const { f, calls } = fake(PNG)
    await Promise.all([planopsPreview(REF, null, { fetcher: f }), planopsPreview(REF, null, { fetcher: f })])
    expect(calls).toHaveLength(1)
  })

  it('lehnt Nicht-Bilder und Fehler ab', async () => {
    await expect(planopsPreview(REF, null, { fetcher: fake('<html>Accès refusé</html>').f })).rejects.toThrow('kein Bild')
    await expect(planopsPreview(REF, null, { fetcher: fake('', 403).f })).rejects.toThrow('Nur-lesen-Link')
    await expect(planopsPreview(REF, null, { fetcher: fake('', 500).f })).rejects.toThrow('(500)')
    const down: Fetcher = async () => {
      throw new TypeError('fetch failed')
    }
    await expect(planopsPreview(REF, null, { fetcher: down })).rejects.toBeInstanceOf(ServiceError)
  })
})
