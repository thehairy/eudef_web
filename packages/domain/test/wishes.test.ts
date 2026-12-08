import { describe, expect, it } from 'vitest'
import { cleanFileName, fileKindOf, fmtBytes, isWishClosed, parseWishKey, shipState, wishKey, wishNotification, parseUserAgent, wishClientSummary } from '../src/index.ts'

describe('Ticketnummern', () => {
  it('je Art eigenes Kürzel', () => {
    expect(wishKey('wish', 12)).toBe('WUN-12')
    expect(wishKey('bug', 7)).toBe('BUG-7')
    expect(wishKey('feedback', 3)).toBe('FED-3')
  })
  it('lesen tolerant, Unbekanntes ist null', () => {
    expect(parseWishKey('bug-7')).toEqual({ kind: 'bug', seq: 7 })
    expect(parseWishKey(' WUN 12 ')).toEqual({ kind: 'wish', seq: 12 })
    expect(parseWishKey('FED3')).toEqual({ kind: 'feedback', seq: 3 })
    expect(parseWishKey('ABC-1')).toBeNull()
    expect(parseWishKey('Kalender')).toBeNull()
  })
  it('abgeschlossen sind Umgesetzt und Abgelehnt', () => {
    expect(isWishClosed('done')).toBe(true)
    expect(isWishClosed('declined')).toBe(true)
    expect(isWishClosed('progress')).toBe(false)
  })
})

describe('Dateien', () => {
  it('Namen ohne Pfad und Steuerzeichen, Endung bleibt', () => {
    expect(cleanFileName('C:\\Users\\x\\bild.png')).toBe('bild.png')
    expect(cleanFileName('../../etc/passwd')).toBe('passwd')
    expect(cleanFileName('a<b>|c.txt')).toBe('abc.txt')
    expect(cleanFileName('   ')).toBe('datei')
    const long = cleanFileName(`${'x'.repeat(300)}.log`)
    expect(long).toHaveLength(160)
    expect(long.endsWith('.log')).toBe(true)
  })
  it('Art und Größe', () => {
    expect(fileKindOf('image/png')).toBe('image')
    expect(fileKindOf('application/pdf')).toBe('pdf')
    expect(fileKindOf('text/plain')).toBe('text')
    expect(fmtBytes(500)).toBe('500 B')
    expect(fmtBytes(412 * 1024)).toBe('412 KB')
    expect(fmtBytes(1.1 * 1024 * 1024)).toBe('1,1 MB')
  })
})

describe('Umsetzung für die Person', () => {
  it('ohne PRs oder mit offenen nichts, alle gemergt „ready“, alle live „live“', () => {
    expect(shipState([])).toBeNull()
    expect(shipState(['open', 'live'])).toBeNull()
    expect(shipState(['merged', 'live'])).toBe('ready')
    expect(shipState(['live', 'live'])).toBe('live')
    expect(shipState(['unknown'])).toBeNull()
  })
})

describe('eine Benachrichtigung je Speichern', () => {
  const base = { kind: 'wish' as const, key: 'WUN-4', title: 'Kalender', status: 'planned' as const, statusChanged: false, comment: '', publicFiles: 0 }
  it('nichts Sichtbares geändert → keine', () => {
    expect(wishNotification(base)).toBeNull()
    expect(wishNotification({ ...base, comment: '   ' })).toBeNull()
  })
  it('Stand + Kommentar + Dateien in einer Nachricht', () => {
    const n = wishNotification({ ...base, statusChanged: true, comment: 'Kommt im nächsten Update.', publicFiles: 2 })!
    expect(n.title).toBe('WUN-4 „Kalender“: Eingeplant')
    expect(n.body).toBe('Stand: Eingeplant\n\nKommt im nächsten Update.\n\n+ 2 Dateien im Ticket')
  })
  it('nur Kommentar: „Neue Antwort“', () => {
    expect(wishNotification({ ...base, comment: 'Frage dazu' })!.title).toBe('WUN-4 „Kalender“: Neue Antwort')
  })
  it('automatisch umgesetzt', () => {
    const n = wishNotification({ ...base, status: 'done', statusChanged: true, shippedNote: 'Ist live.' })!
    expect(n.title).toBe('WUN-4 „Kalender“: Umgesetzt')
    expect(n.body).toContain('Ist live.')
  })
})

describe('Umgebung bei Fehlermeldungen', () => {
  const base = { viewport: { w: 1440, h: 900 }, screen: { w: 2560, h: 1440 }, dpr: 2, touch: false, lang: 'de-DE', dark: true }
  it('erkennt gängige Browser und Systeme', () => {
    expect(parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'))
      .toEqual({ browser: 'Chrome', version: '131', os: 'Windows', mobile: false })
    expect(parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.86').browser).toBe('Edge')
    expect(parseUserAgent('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0')).toMatchObject({ browser: 'Firefox', version: '133', os: 'Linux' })
    expect(parseUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'))
      .toEqual({ browser: 'Safari', version: '18', os: 'iOS 18', mobile: true })
    expect(parseUserAgent('Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36'))
      .toMatchObject({ browser: 'Samsung Internet', os: 'Android 14', mobile: true })
    expect(parseUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15')).toMatchObject({ browser: 'Safari', os: 'macOS' })
    expect(parseUserAgent('irgendwas')).toEqual({ browser: null, version: null, os: null, mobile: false })
  })
  it('fasst die Umgebung kurz zusammen', () => {
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    expect(wishClientSummary({ ...base, ua })).toBe('Chrome 131 · Windows · Fenster 1440 × 900 · Bildschirm 2560 × 1440 @2x')
    expect(wishClientSummary({ ...base, ua: '', dpr: 1, touch: true })).toBe('Browser unbekannt · System unbekannt · Fenster 1440 × 900 · Bildschirm 2560 × 1440 · Touch')
  })
})
