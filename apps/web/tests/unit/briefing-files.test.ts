import { describe, expect, it } from 'vitest'
import { attachmentHeaders, checkBriefingFile, sniffBriefingFile } from '../../server/lib/briefing-attachments.ts'

/** Minimales ZIP: nur lokale Köpfe mit Dateinamen und unkomprimiertem Inhalt (mehr prüft die Erkennung nicht) */
function zip(entries: [string, string][]) {
  return Buffer.concat(entries.map(([name, body]) => {
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034B50, 0)
    head.writeUInt16LE(Buffer.byteLength(name), 26)
    return Buffer.concat([head, Buffer.from(name), Buffer.from(body)])
  }))
}
const ooxml = (part: string) => zip([['[Content_Types].xml', '<Types/>'], ['_rels/.rels', ''], [part, '<x/>']])
const odf = (type: string) => zip([['mimetype', `application/vnd.oasis.opendocument.${type}`], ['content.xml', '<x/>']])
const OLE = Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1, 0, 0, 0, 0])

describe('Briefing-Anlagen: Erkennung am Inhalt (WUN-60)', () => {
  it('erkennt PDF, Office, OpenDocument und alte Office-Dateien', () => {
    expect(sniffBriefingFile(Buffer.from('%PDF-1.7\n…'))).toBe('application/pdf')
    expect(sniffBriefingFile(ooxml('word/document.xml'))).toMatch(/wordprocessingml/)
    expect(sniffBriefingFile(ooxml('xl/workbook.xml'))).toMatch(/spreadsheetml/)
    expect(sniffBriefingFile(ooxml('ppt/presentation.xml'))).toMatch(/presentationml/)
    expect(sniffBriefingFile(odf('text'))).toBe('application/vnd.oasis.opendocument.text')
    expect(sniffBriefingFile(odf('spreadsheet'))).toBe('application/vnd.oasis.opendocument.spreadsheet')
    expect(sniffBriefingFile(odf('presentation'))).toBe('application/vnd.oasis.opendocument.presentation')
    expect(sniffBriefingFile(OLE, 'Befehl.DOC')).toBe('application/msword')
    expect(sniffBriefingFile(OLE, 'liste.xls')).toBe('application/vnd.ms-excel')
    expect(sniffBriefingFile(Buffer.from('GIF89a……'))).toBe('image/gif')
  })

  it('lehnt alles andere ab', () => {
    expect(sniffBriefingFile(Buffer.from('<html><script>alert(1)</script>'))).toBeNull()
    expect(sniffBriefingFile(zip([['payload.exe', 'MZ']]))).toBeNull()
    expect(sniffBriefingFile(ooxml('evil/x.xml'))).toBeNull()
    expect(sniffBriefingFile(odf('text-template'))).toBeNull()
    expect(sniffBriefingFile(odf('graphics'))).toBeNull()
    expect(sniffBriefingFile(OLE, 'nachricht.msg')).toBeNull()
    expect(sniffBriefingFile(OLE)).toBeNull()
  })

  it('ohne Schalter nur Bilder, mit Schalter Dokumente bis 10 MB', () => {
    const pdf = Buffer.from('%PDF-1.4 x').toString('base64')
    expect(() => checkBriefingFile(pdf, 'a.pdf', false)).toThrow(/PNG, JPG oder WebP/)
    expect(checkBriefingFile(pdf, 'a.pdf', true).mime).toBe('application/pdf')
    const big = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(10 * 1024 * 1024)]).toString('base64')
    expect(() => checkBriefingFile(big, 'a.pdf', true)).toThrow(/10 MB/)
    const bigPng = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(3 * 1024 * 1024)]).toString('base64')
    expect(() => checkBriefingFile(bigPng, 'a.png', true)).toThrow(/3 MB/)
  })

  it('liefert Office als Download, PDF und Bilder im Browser, nie ausführbar', () => {
    const pdf = attachmentHeaders({ mime: 'application/pdf', title: 'Lage Süd' })
    expect(pdf['Content-Disposition']).toBe(`inline; filename*=UTF-8''${encodeURIComponent('Lage Süd.pdf')}`)
    expect(pdf['Content-Security-Policy']).toContain('sandbox')
    const docx = attachmentHeaders({ mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', title: 'Befehl' })
    expect(docx['Content-Disposition']).toMatch(/^attachment; filename\*=UTF-8''Befehl\.docx$/)
    expect(docx['X-Content-Type-Options']).toBe('nosniff')
  })
})
