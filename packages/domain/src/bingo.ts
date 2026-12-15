/*
 * Missions-Bingo (Opt-in, Wunsch thehairy 07.12.2026): Wer mitspielt, bekommt zum Missionsbeginn eine eigene
 * 5×5-Karte aus dem gemeinsamen Feldpool, die Mitte ist frei. Jeder hakt nur auf seiner eigenen Karte ab
 * (Wunsch thehairy 15.12.2026, BUG-24): hakt jemand anderes dasselbe Feld ab, bleibt es bei mir offen. Nur automatische
 * Felder, die das Portal selbst erkennt, gelten für alle Karten. Die Bingo-Verwaltung sieht und korrigiert die
 * Abhakungen aller. Bingo = eine volle Reihe, Spalte oder Diagonale; die Runde läuft danach weiter (Platz 2, 3 …)
 * bis zum Missionsende.
 *
 * Regeln zu Feldern über Personen: Sie kommen nur in eine Runde, wenn die genannte Person selbst mitspielt, und nie
 * auf ihre eigene Karte (sonst lohnt es sich, sie absichtlich auszulösen).
 *
 * Verweise auf Felder in Karten und Meldungen: 'f<id>' Feld aus dem Pool, 'a:<schlüssel>' automatisches Feld,
 * 'free' die freie Mitte.
 */

export const BINGO_SETTING = 'bingo'

/** Felder, die das Portal selbst erkennt */
export const BINGO_AUTO = ['late_signoff', 'empty_slot', 'ended_early'] as const
export type BingoAutoKey = (typeof BINGO_AUTO)[number]

export const BINGO_AUTO_LABEL: Record<BingoAutoKey, { text: string, hint: string }> = {
  late_signoff: { text: 'Abmeldung in der letzten Stunde', hint: 'Jemand sagt in der Stunde vor Beginn ab (Rückmeldung „Nein“).' },
  empty_slot: { text: 'Ein Slot bleibt leer', hint: 'Zum Beginn ist mindestens ein Slot in einer offenen Gruppe frei.' },
  ended_early: { text: 'Mission endet vorzeitig', hint: 'Die Mission wird vorzeitig beendet oder abgebrochen.' },
}

export interface BingoSettings {
  /** Hauptschalter: aus = kein Reiter, keine Konto-Karte, keine Runden, kein Discord-Post */
  enabled: boolean
  /** Automatische Felder einzeln an/aus */
  auto: Record<BingoAutoKey, boolean>
}

export const DEFAULT_BINGO_SETTINGS: BingoSettings = {
  enabled: false,
  auto: { late_signoff: true, empty_slot: true, ended_early: true },
}

export function normalizeBingoSettings(value: unknown): BingoSettings {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<BingoSettings>
  const auto = (v.auto && typeof v.auto === 'object' ? v.auto : {}) as Partial<Record<BingoAutoKey, unknown>>
  return {
    enabled: v.enabled === true,
    auto: Object.fromEntries(BINGO_AUTO.map(k => [k, auto[k] !== false])) as Record<BingoAutoKey, boolean>,
  }
}

/* ── Verweise ───────────────────────────────────────────────────────────────── */

export const BINGO_FREE = 'free'
export const BINGO_SIZE = 5
export const BINGO_CELLS = BINGO_SIZE * BINGO_SIZE
/** Felder je Karte ohne die freie Mitte */
export const BINGO_NEEDED = BINGO_CELLS - 1
const CENTER = Math.floor(BINGO_CELLS / 2)

export const fieldRef = (id: number) => `f${id}`
export const autoRef = (key: BingoAutoKey) => `a:${key}`

export type BingoRef = { kind: 'field', id: number } | { kind: 'auto', key: BingoAutoKey } | { kind: 'free' }

export function parseBingoRef(ref: string): BingoRef | null {
  if (ref === BINGO_FREE) return { kind: 'free' }
  const f = /^f(\d{1,10})$/.exec(ref)
  if (f) return { kind: 'field', id: Number(f[1]) }
  if (ref.startsWith('a:') && (BINGO_AUTO as readonly string[]).includes(ref.slice(2))) return { kind: 'auto', key: ref.slice(2) as BingoAutoKey }
  return null
}

/* ── Feldtexte ─────────────────────────────────────────────────────────────── */

export const BINGO_TEXT_MIN = 3
export const BINGO_TEXT_MAX = 60

/** Fehlertext für ein neues Feld oder null */
export function bingoFieldProblem(text: string, existing: readonly string[] = []): string | null {
  const t = text.trim()
  if (t.length < BINGO_TEXT_MIN) return `Mindestens ${BINGO_TEXT_MIN} Zeichen.`
  if (t.length > BINGO_TEXT_MAX) return `Höchstens ${BINGO_TEXT_MAX} Zeichen, damit es aufs Feld passt.`
  const norm = (x: string) => x.trim().toLocaleLowerCase('de').replace(/\s+/g, ' ')
  if (existing.some(e => norm(e) === norm(t))) return 'Dieses Feld gibt es schon.'
  return null
}

/* ── Phase einer Runde ─────────────────────────────────────────────────────── */

export type BingoPhase = 'off' | 'pre' | 'live' | 'over'

/**
 * Nur veröffentlichte Missionen spielen; vor Beginn „pre“, bis die Mission abgeschlossen ist „live“ (auch in der
 * Überziehung), danach „over“
 */
export function bingoPhase(m: { status: string, startsAt: Date, endsAt: Date, closedAt: Date | null }, now: Date): BingoPhase {
  if (m.status === 'ended') return 'over'
  if (m.status !== 'published') return 'off'
  if (now < m.startsAt) return 'pre'
  if (!m.closedAt || now < m.closedAt) return 'live'
  return 'over'
}

/* ── Karten ────────────────────────────────────────────────────────────────── */

export interface BingoPoolField { id: number, subjectId: number | null }

/**
 * Verweise, die auf die Karte von `owner` dürfen: allgemeine Felder, Felder über andere Mitspieler, eingeschaltete
 * automatische Felder. Felder über Personen, die nicht mitspielen, und über `owner` selbst fallen weg.
 */
export function eligibleRefs(pool: readonly BingoPoolField[], players: ReadonlySet<number>, owner: number, auto: readonly BingoAutoKey[]): string[] {
  return [
    ...pool.filter(f => f.subjectId == null || (f.subjectId !== owner && players.has(f.subjectId))).map(f => fieldRef(f.id)),
    ...auto.map(autoRef),
  ]
}

/** Zufall mit Startwert (mulberry32), damit Tests und das Austeilen nachvollziehbar sind */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function seedOf(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const a = items.slice()
  const r = rng(seed)
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/** 24 zufällige Felder plus freie Mitte; null, wenn der Pool für diese Person zu klein ist */
export function dealCard(refs: readonly string[], seed: number): string[] | null {
  const unique = [...new Set(refs)]
  if (unique.length < BINGO_NEEDED) return null
  const cells = seededShuffle(unique, seed).slice(0, BINGO_NEEDED)
  cells.splice(CENTER, 0, BINGO_FREE)
  return cells
}

/* ── Auswertung ────────────────────────────────────────────────────────────── */

/** Alle Reihen, Spalten und beide Diagonalen als Indizes 0–24 */
export const BINGO_LINES: readonly (readonly number[])[] = (() => {
  const idx = [...Array(BINGO_SIZE).keys()]
  return [
    ...idx.map(r => idx.map(c => r * BINGO_SIZE + c)),
    ...idx.map(c => idx.map(r => r * BINGO_SIZE + c)),
    idx.map(i => i * BINGO_SIZE + i),
    idx.map(i => i * BINGO_SIZE + (BINGO_SIZE - 1 - i)),
  ]
})()

export interface BingoProgress {
  /** Markierte Felder in der besten Linie (0–5) */
  best: number
  /** Erste volle Linie oder null */
  line: readonly number[] | null
}

export function cardProgress(cells: readonly string[], marked: ReadonlySet<string>): BingoProgress {
  const on = (i: number) => cells[i] === BINGO_FREE || marked.has(cells[i]!)
  let best = 0
  let line: readonly number[] | null = null
  for (const l of BINGO_LINES) {
    const n = l.filter(on).length
    if (n > best) best = n
    if (n === BINGO_SIZE && !line) line = l
  }
  return { best, line }
}

/**
 * Nach welcher gültigen Meldung (Index in `refsInOrder`) die Karte zum ersten Mal Bingo hat, sonst null.
 * Zurückgenommene Meldungen gehören nicht in die Liste.
 */
export function firstBingo(cells: readonly string[], refsInOrder: readonly string[]): number | null {
  const marked = new Set<string>()
  const onCard = new Set(cells)
  for (const [i, ref] of refsInOrder.entries()) {
    marked.add(ref)
    if (onCard.has(ref) && cardProgress(cells, marked).line) return i
  }
  return null
}

/**
 * Abhakungen, die für die Karte von `owner` zählen, in Reihenfolge: automatische Felder (ohne Person) und die
 * eigenen. Dasselbe Feld zählt nur beim ersten Mal.
 */
export function marksFor<T extends { ref: string, by: number | null }>(reports: readonly T[], owner: number): T[] {
  const seen = new Set<string>()
  return reports.filter((r) => {
    if ((r.by != null && r.by !== owner) || seen.has(r.ref)) return false
    seen.add(r.ref)
    return true
  })
}
