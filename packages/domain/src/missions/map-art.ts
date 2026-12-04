/*
 * Kartenmotiv nach Biom (MI-04): deterministisches SVG aus dem Kartennamen, wie in der Demo.
 * Unbekannte Karten (Freitext) bekommen ein Biom aus dem Namen.
 */

export const BIOMES = [
  { key: 'insel', label: 'Insel / Küste' },
  { key: 'wald', label: 'Wald / Mitteleuropa' },
  { key: 'wueste', label: 'Wüste' },
  { key: 'winter', label: 'Winter' },
  { key: 'tropen', label: 'Tropen / Dschungel' },
  { key: 'steppe', label: 'Steppe / Halbwüste' },
] as const

const PALETTE: Record<string, [string, string, string, string]> = {
  insel: ['#173246', '#2C5C74', '#C9B27A', '#5E8A6A'],
  wald: ['#16251B', '#2F4A32', '#4F6B3E', '#7E8F5A'],
  wueste: ['#2E2416', '#6B5130', '#A88654', '#C9A86E'],
  winter: ['#1C2530', '#4C5D6E', '#A9B8C6', '#E3EAF0'],
  tropen: ['#0F2A26', '#1F5A4E', '#3E8A5E', '#8CC07A'],
  steppe: ['#26261A', '#55553A', '#8A8A5C', '#B8A974'],
}

/** Biom einer Freitext-Karte aus dem Namen */
export function guessBiome(map: string): string {
  const b = ['wald', 'steppe', 'insel', 'wueste', 'tropen', 'winter']
  let h = 0
  for (const ch of map) h = (h + ch.charCodeAt(0)) % 997
  return b[h % b.length]!
}

export function mapArtSvg(name: string, biome: string, w: number, h: number): string {
  const pal = PALETTE[biome] ?? PALETTE.wald!
  let seed = 0
  for (let i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) >>> 0
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const ridge = (base: number, amp: number, steps: number) => {
    const pts: [number, number][] = []
    for (let x = 0; x <= steps; x++) pts.push([Math.round(x / steps * w), Math.round(base + (rnd() - 0.5) * amp)])
    return pts
  }
  const poly = (pts: [number, number][]) => `M0 ${h} L${pts.map(p => `${p[0]} ${p[1]}`).join(' L')} L${w} ${h} Z`
  const line = (pts: [number, number][]) => `M${pts.map(p => `${p[0]} ${p[1]}`).join(' L')}`
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><rect width="${w}" height="${h}" fill="${pal[0]}"/>`
  if (biome === 'insel') {
    const cx = w * (0.35 + rnd() * 0.3)
    const cy = h * (0.45 + rnd() * 0.2)
    const rx = w * (0.22 + rnd() * 0.12)
    const ry = h * (0.28 + rnd() * 0.12)
    const pts: [number, number][] = []
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2
      const f = 0.75 + rnd() * 0.4
      pts.push([Math.round(cx + Math.cos(a) * rx * f), Math.round(cy + Math.sin(a) * ry * f)])
    }
    out += `<rect width="${w}" height="${h}" fill="${pal[1]}" opacity="0.35"/>`
    out += `<path d="${line(pts)} Z" fill="${pal[2]}" stroke="${pal[2]}" stroke-width="${Math.max(2, w / 80)}" stroke-linejoin="round" opacity="0.9"/>`
    out += `<path d="${line(pts.map(p => [Math.round(cx + (p[0] - cx) * 0.62), Math.round(cy + (p[1] - cy) * 0.62)]))} Z" fill="${pal[3]}" opacity="0.85"/>`
  }
  else {
    ([[0.38, 0.35, pal[1]], [0.58, 0.3, pal[2]], [0.8, 0.22, pal[3]]] as const).forEach((l, k) => {
      out += `<path d="${poly(ridge(h * l[0], h * l[1], 7 + k * 3))}" fill="${l[2]}" opacity="${0.75 + k * 0.08}"/>`
    })
  }
  for (let i = 0; i < 3; i++) out += `<path d="${line(ridge(h * (0.25 + i * 0.25), h * 0.18, 9))}" fill="none" stroke="#E8EAED" stroke-opacity="0.13" stroke-width="1"/>`
  const g = Math.max(12, Math.round(h / 4))
  for (let i = g; i < w; i += g) out += `<path d="M${i} 0 V${h}" stroke="#E8EAED" stroke-opacity="0.06"/>`
  for (let i = g; i < h; i += g) out += `<path d="M0 ${i} H${w}" stroke="#E8EAED" stroke-opacity="0.06"/>`
  return `${out}</svg>`
}

export function mapArtUrl(name: string, biome: string | null | undefined, w: number, h: number): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(mapArtSvg(name || '?', biome || guessBiome(name || '?'), w, h))}`
}
