/*
 * Einsatz-Galerie: Bild im Browser verkleinern, bevor es hochgeladen wird (Plan 07.12.2026). Lange Seite 2560 px und
 * Vorschau 480 px als WebP; wo der Browser kein WebP schreiben kann (ältere Safari), als JPG. Beim Neuzeichnen fallen
 * EXIF- und Ortsdaten weg, die Ausrichtung aus EXIF wird vorher angewandt.
 */
import { fitSize } from '@eudef/domain'

export interface ShrunkImage { blob: Blob, width: number, height: number }

async function draw(bitmap: ImageBitmap, max: number, quality: number): Promise<ShrunkImage> {
  const { width, height } = fitSize(bitmap.width, bitmap.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Der Browser kann das Bild nicht verkleinern.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, width, height)
  const toBlob = (type: string) => new Promise<Blob | null>(r => canvas.toBlob(r, type, quality))
  let blob = await toBlob('image/webp')
  if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg')
  if (!blob) throw new Error('Der Browser kann das Bild nicht umrechnen.')
  return { blob, width, height }
}

/** Große Fassung und Vorschau aus einer Datei */
export async function shrinkImage(file: File, opts: { longSide: number, thumbSide: number, quality: number, thumbQuality: number, maxInputMb: number }) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Nur Bilder (PNG, JPG oder WebP).')
  if (file.size > opts.maxInputMb * 1024 * 1024) throw new Error(`Die Datei ist größer als ${opts.maxInputMb} MB.`)
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const large = await draw(bitmap, opts.longSide, opts.quality)
    const thumb = await draw(bitmap, opts.thumbSide, opts.thumbQuality)
    return { large, thumb, original: { width: bitmap.width, height: bitmap.height, bytes: file.size } }
  }
  finally {
    bitmap.close()
  }
}

/** Blob als Base64 ohne „data:“-Präfix */
export function blobBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''))
    r.onerror = () => reject(r.error ?? new Error('Lesen fehlgeschlagen'))
    r.readAsDataURL(blob)
  })
}

export const fmtBytes = (n: number) => n >= 1024 * 1024 ? `${(n / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
