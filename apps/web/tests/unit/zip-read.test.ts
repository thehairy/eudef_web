/**
 * ZIP im Browser lesen (utils/zip-read.ts) mit einer kleinen, hier gebauten ZIP: gespeichert und Deflate, UTF-8-Namen,
 * Filter, Ordner-Einträge, Kommentar am Ende, keine ZIP.
 */
import { crc32, deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { readZipTexts } from '../../app/utils/zip-read.ts'

interface In { name: string, text: string, deflate?: boolean }

function zip(entries: In[], comment = ''): Blob {
  const locals: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8')
    const raw = Buffer.from(e.text, 'utf8')
    const data = e.deflate ? deflateRawSync(raw) : raw
    const crc = crc32(raw)
    const loc = Buffer.alloc(30)
    loc.writeUInt32LE(0x04034B50, 0)
    loc.writeUInt16LE(20, 4)
    loc.writeUInt16LE(0x800, 6)
    loc.writeUInt16LE(e.deflate ? 8 : 0, 8)
    loc.writeUInt32LE(crc, 14)
    loc.writeUInt32LE(data.length, 18)
    loc.writeUInt32LE(raw.length, 22)
    loc.writeUInt16LE(name.length, 26)
    loc.writeUInt16LE(0, 28)
    locals.push(loc, name, data)
    const cen = Buffer.alloc(46)
    cen.writeUInt32LE(0x02014B50, 0)
    cen.writeUInt16LE(20, 4)
    cen.writeUInt16LE(20, 6)
    cen.writeUInt16LE(0x800, 8)
    cen.writeUInt16LE(e.deflate ? 8 : 0, 10)
    cen.writeUInt32LE(crc, 16)
    cen.writeUInt32LE(data.length, 20)
    cen.writeUInt32LE(raw.length, 24)
    cen.writeUInt16LE(name.length, 28)
    cen.writeUInt32LE(offset, 42)
    central.push(cen, name)
    offset += 30 + name.length + data.length
  }
  const cd = Buffer.concat(central)
  const c = Buffer.from(comment, 'utf8')
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054B50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(cd.length, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(c.length, 20)
  return new Blob([Buffer.concat([...locals, cd, end, c])])
}

describe('ZIP lesen', () => {
  it('liest nur gewünschte Einträge, gespeichert und Deflate, mit Umlauten und Kommentar am Ende', async () => {
    const big = `[${Array.from({ length: 500 }, (_, i) => `"muster_${i}"`).join(',')}]`
    const blob = zip([
      { name: 'repo/', text: '' },
      { name: 'repo/Klassen/Standard/fn_Klasse_Standard_None.sqf', text: big, deflate: true },
      { name: 'repo/Klassen/Standard/fn_Klasse_Standard_Gefreiter.sqf', text: '["äöü_test"]' },
      { name: 'repo/Bilder/gross.paa', text: 'x'.repeat(10_000), deflate: true },
    ], 'Kommentar am Ende')
    const out = await readZipTexts(blob, n => n.endsWith('.sqf'))
    expect(out.map(o => o.name)).toEqual(['repo/Klassen/Standard/fn_Klasse_Standard_None.sqf', 'repo/Klassen/Standard/fn_Klasse_Standard_Gefreiter.sqf'])
    expect(out[0]!.text).toBe(big)
    expect(out[1]!.text).toBe('["äöü_test"]')
  })

  it('keine ZIP: verständlicher Fehler', async () => {
    await expect(readZipTexts(new Blob(['kein zip']), () => true)).rejects.toThrow('Keine ZIP-Datei')
  })
})
