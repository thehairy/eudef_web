import { describe, expect, it } from 'vitest'
import { cleanFileName, fileKindOf, fmtBytes, isWishClosed, parseWishKey, shipState, wishKey, wishNotification } from '../src/index.ts'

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
