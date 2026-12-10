/* Zeichenhilfen für den Hintergrund der Landingpage (components/landing/Backdrop.vue) */

/** Pseudozufall mit festem Startwert: Karte und Sterne sehen bei jedem Besuch gleich aus */
function seeded(seed: number) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

let topoCache: string | null = null

/**
 * Höhenlinien mit Planquadraten als PNG (Data-URL), einmal je Seitenaufruf erzeugt (~30 ms).
 * Rauschfeld aus drei Oktaven, Linien per Marching Squares, jede fünfte Linie kräftiger.
 */
export function topoImage(): string {
  if (topoCache) return topoCache
  const W = 1400, H = 1000, S = 8, cols = W / S + 1, rows = H / S + 1
  const rnd = seeded(7)
  const g = 32
  const perm = Array.from({ length: g * g }, rnd)
  const at = (a: number, b: number) => perm[((b % g + g) % g) * g + ((a % g + g) % g)]!
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = smooth(x - xi), yf = smooth(y - yi)
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1)
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf
  }
  const f = new Float32Array(cols * rows)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = i / cols * 6, y = j / rows * 4.3
      f[j * cols + i] = noise(x, y) * 0.6 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.12
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  type P = [number, number]
  let n = 0
  for (let lv = 0.12; lv < 0.9; lv += 0.028, n++) {
    ctx.beginPath()
    ctx.strokeStyle = n % 5 === 0 ? 'rgba(141,184,232,.55)' : 'rgba(130,150,185,.3)'
    ctx.lineWidth = n % 5 === 0 ? 1.4 : 0.9
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const a = f[j * cols + i]!, b = f[j * cols + i + 1]!, c = f[(j + 1) * cols + i + 1]!, d = f[(j + 1) * cols + i]!
        const k = Number(a > lv) | Number(b > lv) << 1 | Number(c > lv) << 2 | Number(d > lv) << 3
        if (k === 0 || k === 15) continue
        const x = i * S, y = j * S
        const t = (p: number, q: number) => (lv - p) / (q - p)
        const T: P = [x + S * t(a, b), y], R: P = [x + S, y + S * t(b, c)], B: P = [x + S * t(d, c), y + S], L: P = [x, y + S * t(a, d)]
        const seg: Record<number, P[]> = { 1: [L, T], 2: [T, R], 3: [L, R], 4: [R, B], 5: [L, T, R, B], 6: [T, B], 7: [L, B], 8: [B, L], 9: [B, T], 10: [T, R, B, L], 11: [B, R], 12: [R, L], 13: [R, T], 14: [T, L] }
        const pts = seg[k]!
        for (let s = 0; s < pts.length; s += 2) {
          ctx.moveTo(...pts[s]!)
          ctx.lineTo(...pts[s + 1]!)
        }
      }
    }
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(74,134,197,.22)'
  ctx.lineWidth = 1
  for (let x = 0; x <= W; x += 175) {
    ctx.beginPath()
    ctx.moveTo(x + 0.5, 0)
    ctx.lineTo(x + 0.5, H)
    ctx.stroke()
  }
  for (let y = 0; y <= H; y += 175) {
    ctx.beginPath()
    ctx.moveTo(0, y + 0.5)
    ctx.lineTo(W, y + 0.5)
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(141,184,232,.35)'
  ctx.font = '500 10px "JetBrains Mono", monospace'
  for (let x = 0; x < W; x += 175) {
    for (let y = 0; y < H; y += 175) ctx.fillText(`${String(48 + x / 175).padStart(2, '0')}${String(17 + y / 175).padStart(2, '0')}`, x + 6, y + 14)
  }
  topoCache = canvas.toDataURL('image/png')
  return topoCache
}

export interface Star { x: number, y: number, z: number, gold: boolean, ph: number, vx: number, vy: number }

/** Lichtpunkte in drei Tiefen, etwa jeder zwölfte ein goldener Stern */
export function makeStars(w: number, h: number, count = 170): Star[] {
  const r = seeded(3)
  return Array.from({ length: count }, () => {
    const z = r() < 0.55 ? 1 : r() < 0.7 ? 2 : 3
    return { x: r() * w, y: r() * h * 1.5, z, gold: r() < 0.08, ph: r() * 6.28, vx: (r() - 0.5) * 0.05 * z, vy: -0.03 * z }
  })
}

/** Ein Bild des Sternenfelds; `move` lässt die Punkte treiben (aus bei reduzierter Bewegung) */
export function drawStars(ctx: CanvasRenderingContext2D, stars: Star[], o: { w: number, h: number, scroll: number, t: number, k: number, move: boolean }) {
  ctx.clearRect(0, 0, o.w, o.h)
  const H = o.h * 1.5
  for (const p of stars) {
    if (o.move) {
      p.x += p.vx
      p.y += p.vy
    }
    if (p.x < -10) p.x = o.w + 10
    if (p.x > o.w + 10) p.x = -10
    if (p.y < -10) p.y += H
    const y = ((p.y - o.scroll * 0.08 * p.z) % H + H) % H - o.h * 0.25
    const tw = o.move ? 0.6 + 0.4 * Math.sin(o.t / 900 + p.ph) : 0.8
    if (p.gold) {
      ctx.fillStyle = `rgba(240,195,106,${0.55 * tw * Math.min(o.k, 1.4)})`
      const R = 2.2 + p.z
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R * 0.45 : R
        ctx.lineTo(p.x + Math.cos(a) * rr, y + Math.sin(a) * rr)
      }
      ctx.closePath()
      ctx.fill()
    }
    else {
      ctx.fillStyle = `rgba(141,184,232,${(0.2 + 0.2 * p.z) * tw * o.k})`
      ctx.beginPath()
      ctx.arc(p.x, y, 0.6 + p.z * 0.6, 0, 6.28)
      ctx.fill()
    }
  }
}

/** Lage der drei Lichtkegel (vw/vh) je Abschnitt; danach bleibt die letzte */
export const ORB_POSITIONS: readonly (readonly [number, number])[][] = [
  [[-10, -20], [70, 10], [40, 60]],
  [[55, -10], [-5, 40], [10, 70]],
  [[-15, 30], [75, 55], [50, -10]],
  [[60, 40], [5, 0], [-10, 70]],
  [[20, 60], [70, 70], [40, 30]],
]

/** Abschnittsname für die Lageleiste aus der Kennzeile („02 / ÜBER EUDEF“) */
export function sectionLabel(el: Element): { nr: string, title: string } {
  if (el.tagName === 'FOOTER') return { nr: '—', title: 'KONTAKT' }
  if (el.getAttribute('data-testid') === 'landing-hero') return { nr: '00', title: 'START' }
  const eyebrow = el.querySelector('p.font-mono')?.textContent?.trim() ?? ''
  const m = eyebrow.match(/^(\d+)\s*\/\s*(.+)$/)
  if (m) return { nr: m[1]!, title: m[2]!.toUpperCase() }
  const h = el.querySelector('h2')?.textContent?.trim()
  return { nr: '··', title: (h || el.id).toUpperCase().slice(0, 28) }
}
