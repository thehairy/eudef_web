import { describe, expect, it } from 'vitest'
import {
  briefingFileAccept, briefingFileName, briefingFileType, briefingReadingErrors, normalizeBriefing, READING_MAX_LINKS, readingHostAllowed, readingLinkError,
} from '../src/missions/briefing.ts'

describe('Further Reading im Briefing (WUN-60)', () => {
  it('erlaubt nur cloud.eudef.eu und google.com samt Unterdomains', () => {
    expect(readingHostAllowed('cloud.eudef.eu')).toBe(true)
    expect(readingHostAllowed('CLOUD.eudef.eu.')).toBe(true)
    expect(readingHostAllowed('docs.google.com')).toBe(true)
    expect(readingHostAllowed('google.com')).toBe(true)
    expect(readingHostAllowed('eudef.eu')).toBe(false)
    expect(readingHostAllowed('x.cloud.eudef.eu')).toBe(false)
    expect(readingHostAllowed('evilgoogle.com')).toBe(false)
    expect(readingHostAllowed('google.com.example.org')).toBe(false)
  })

  it('prüft Adressen mit verständlichen Fehlern', () => {
    expect(readingLinkError('https://cloud.eudef.eu/s/abc123')).toBe('')
    expect(readingLinkError('https://docs.google.com/document/d/xyz/edit')).toBe('')
    expect(readingLinkError('')).toMatch(/Adresse eintragen/)
    expect(readingLinkError('cloud.eudef.eu/s/abc')).toMatch(/https:\/\//)
    expect(readingLinkError('http://cloud.eudef.eu/s/abc')).toMatch(/https/)
    expect(readingLinkError('https://user:pw@cloud.eudef.eu/')).toMatch(/Zugangsdaten/)
    expect(readingLinkError('https://example.org/datei.pdf')).toMatch(/cloud\.eudef\.eu/)
    expect(readingLinkError('javascript:alert(1)')).not.toBe('')
  })

  it('meldet Fehler je Zeile, leere Zeilen zählen nicht', () => {
    expect(briefingReadingErrors(undefined)).toEqual([])
    expect(briefingReadingErrors([{ title: '', url: '' }, { title: 'Lage', url: 'https://cloud.eudef.eu/s/1' }])).toEqual([])
    expect(briefingReadingErrors([{ title: 'A', url: 'https://cloud.eudef.eu/s/1' }, { title: 'B', url: 'https://example.org' }]))
      .toEqual([expect.stringMatching(/^Further Reading, Link 2: /)])
    expect(briefingReadingErrors('x')).toHaveLength(1)
    expect(briefingReadingErrors(Array.from({ length: READING_MAX_LINKS + 1 }, () => ({ title: '', url: '' })))).toHaveLength(1)
  })

  it('normalizeBriefing behält nur gültige Links, Titel fällt auf den Host zurück', () => {
    const b = normalizeBriefing({ reading: [
      { title: '  Hintergrund  ', url: ' https://cloud.eudef.eu/s/abc ' },
      { title: 'Böse', url: 'https://example.org' },
      { title: '', url: 'https://drive.google.com/file/d/1' },
      { title: 'leer', url: '' },
      'quatsch',
    ] })
    expect(b.reading).toEqual([
      { title: 'Hintergrund', url: 'https://cloud.eudef.eu/s/abc' },
      { title: 'drive.google.com', url: 'https://drive.google.com/file/d/1' },
    ])
    expect(normalizeBriefing({ reading: [] }).reading).toBeUndefined()
  })
})

describe('Briefing-Anlagen: Dateitypen (WUN-60)', () => {
  it('kennt Bilder, PDF, Office und OpenDocument', () => {
    expect(briefingFileType('application/pdf')?.label).toBe('PDF')
    expect(briefingFileType('application/vnd.oasis.opendocument.spreadsheet')?.ext).toBe('ods')
    expect(briefingFileType('text/html')).toBeNull()
    expect(briefingFileAccept(false)).not.toContain('pdf')
    expect(briefingFileAccept(true)).toContain('.docx')
  })

  it('baut einen sicheren Dateinamen mit Endung', () => {
    expect(briefingFileName('Hintergrund Lage', 'application/pdf')).toBe('Hintergrund Lage.pdf')
    expect(briefingFileName('plan.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')).toBe('plan.xlsx')
    expect(briefingFileName('../a/b:c', 'application/pdf')).toBe('.. a b c.pdf')
    expect(briefingFileName('', 'image/png')).toBe('Anlage.png')
  })
})
