/**
 * ZIP im Browser lesen, ohne die ganze Datei zu laden: Inhaltsverzeichnis vom Ende, dann nur die gewünschten Einträge
 * (gespeichert oder Deflate über DecompressionStream). Für den Import des Arsenal-Scripts (GitHub-ZIP, gut 100 MB, davon
 * werden nur die Waffenklassen-Dateien gebraucht). Kein ZIP64 (über 4 GB oder 65.535 Einträge).
 */

export interface ZipTextEntry {
  name: string
  text: string
}

const EOCD = 0x06054B50
const CEN = 0x02014B50
const LOC = 0x04034B50

async function bytes(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer())
}

async function inflateRaw(data: Blob): Promise<Uint8Array> {
  const stream = data.stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Einträge, deren Name `want` erfüllt, als Text (UTF-8) */
export async function readZipTexts(blob: Blob, want: (name: string) => boolean): Promise<ZipTextEntry[]> {
  // Ende des Archivs: EOCD steht in den letzten 22 Byte + Kommentar (höchstens 64 KB)
  const tailStart = Math.max(0, blob.size - 22 - 0xFFFF)
  const tail = await bytes(blob, tailStart, blob.size)
  let eocd = -1
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('Keine ZIP-Datei (Inhaltsverzeichnis nicht gefunden).')
  const count = tail.getUint16(eocd + 10, true)
  const cdSize = tail.getUint32(eocd + 12, true)
  const cdOffset = tail.getUint32(eocd + 16, true)
  if (count === 0xFFFF || cdOffset === 0xFFFFFFFF) throw new Error('ZIP64 wird nicht unterstützt. Bitte die Waffenklassen-Ordner einzeln packen.')

  const cd = await bytes(blob, cdOffset, cdOffset + cdSize)
  const utf8 = new TextDecoder('utf-8')
  const latin = new TextDecoder('latin1')
  const picked: { name: string, method: number, size: number, offset: number }[] = []
  let p = 0
  for (let n = 0; n < count && p + 46 <= cd.byteLength; n++) {
    if (cd.getUint32(p, true) !== CEN) throw new Error('ZIP-Inhaltsverzeichnis beschädigt.')
    const flags = cd.getUint16(p + 8, true)
    const method = cd.getUint16(p + 10, true)
    const size = cd.getUint32(p + 20, true)
    const nameLen = cd.getUint16(p + 28, true)
    const extraLen = cd.getUint16(p + 30, true)
    const commentLen = cd.getUint16(p + 32, true)
    const offset = cd.getUint32(p + 42, true)
    const raw = new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen)
    const name = (flags & 0x800 ? utf8 : latin).decode(raw)
    if (!name.endsWith('/') && want(name)) picked.push({ name, method, size, offset })
    p += 46 + nameLen + extraLen + commentLen
  }

  const out: ZipTextEntry[] = []
  for (const e of picked) {
    const head = await bytes(blob, e.offset, e.offset + 30)
    if (head.getUint32(0, true) !== LOC) throw new Error(`ZIP-Eintrag beschädigt: ${e.name}`)
    const start = e.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true)
    const data = blob.slice(start, start + e.size)
    let content: Uint8Array
    if (e.method === 0) content = new Uint8Array(await data.arrayBuffer())
    else if (e.method === 8) content = await inflateRaw(data)
    else throw new Error(`Packverfahren ${e.method} wird nicht unterstützt: ${e.name}`)
    out.push({ name: e.name, text: utf8.decode(content) })
  }
  return out
}
