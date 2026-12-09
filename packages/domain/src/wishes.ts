/**
 * Feedback & Wünsche als Tickets: Arten mit eigener Nummernfolge (WUN-12, BUG-7, FED-3), Stände als Board-Spalten,
 * Prioritäten, Dateien und der Stand verknüpfter Pull Requests. Reine Regeln, ohne Datenbank.
 */

export const WISH_KINDS = ['wish', 'bug', 'feedback'] as const
export const WISH_STATUSES = ['new', 'planned', 'progress', 'done', 'declined'] as const
export const WISH_PRIORITIES = ['low', 'mid', 'high', 'crit'] as const
export type WishKind = (typeof WISH_KINDS)[number]
export type WishStatus = (typeof WISH_STATUSES)[number]
export type WishPriority = (typeof WISH_PRIORITIES)[number]

export const WISH_KIND_PREFIX: Record<WishKind, string> = { wish: 'WUN', bug: 'BUG', feedback: 'FED' }
export const WISH_KIND_LABEL: Record<WishKind, string> = { wish: 'Wunsch', bug: 'Fehler', feedback: 'Feedback' }
export const WISH_STATUS_LABEL: Record<WishStatus, string> = { new: 'Neu', planned: 'Eingeplant', progress: 'In Arbeit', done: 'Umgesetzt', declined: 'Abgelehnt' }
export const WISH_PRIORITY_LABEL: Record<WishPriority, string> = { low: 'Niedrig', mid: 'Mittel', high: 'Hoch', crit: 'Kritisch' }

/** Abgeschlossene Stände: im Board nur die letzten Tage, keine Nachfragen mehr */
export const WISH_CLOSED: readonly WishStatus[] = ['done', 'declined']
export const isWishClosed = (s: WishStatus) => WISH_CLOSED.includes(s)

/** Ticketnummer, z. B. „BUG-7“ */
export function wishKey(kind: WishKind, seq: number): string {
  return `${WISH_KIND_PREFIX[kind]}-${seq}`
}

/** „bug-7“, „BUG 7“ → { kind: 'bug', seq: 7 }; sonst null */
export function parseWishKey(text: string): { kind: WishKind, seq: number } | null {
  const m = /^\s*([a-z]{3})[-\s]?(\d{1,6})\s*$/i.exec(text)
  if (!m) return null
  const kind = (Object.keys(WISH_KIND_PREFIX) as WishKind[]).find(k => WISH_KIND_PREFIX[k] === m[1]!.toUpperCase())
  return kind ? { kind, seq: Number(m[2]) } : null
}

/* ---------- Dateien ---------- */

export const WISH_FILES = {
  /** je Datei; liegt in der Datenbank (MEDIUMBLOB) und geht als Base64 über die Leitung */
  maxBytes: 8 * 1024 * 1024,
  /** je Ticket insgesamt */
  maxPerTicket: 10,
  /** beim Einreichen und je Nachfrage */
  maxPerMessage: 5,
  /** Hochgeladen, aber nicht abgeschickt: so lange aufheben */
  stagedHours: 24,
  accept: 'image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,.log,.txt',
} as const

export type WishFileKind = 'image' | 'pdf' | 'text'

/** Dateiname ohne Pfad und Steuerzeichen, höchstens 160 Zeichen, Endung bleibt erhalten */
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f"<>|:*?]/g, '').replace(/\s+/g, ' ').trim()
  if (!clean) return 'datei'
  if (clean.length <= 160) return clean
  const dot = clean.lastIndexOf('.')
  const ext = dot > 0 && clean.length - dot <= 10 ? clean.slice(dot) : ''
  return clean.slice(0, 160 - ext.length) + ext
}

export const fileKindOf = (mime: string): WishFileKind => (mime.startsWith('image/') ? 'image' : mime === 'application/pdf' ? 'pdf' : 'text')

/** „412 KB“, „1,1 MB“ */
export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`
  const kb = n / 1024
  if (kb < 1024) return `${Math.round(kb)} KB`
  return `${(kb / 1024).toFixed(1).replace('.', ',')} MB`
}

/* ---------- Pull Requests ---------- */

/** offen (Entwurf oder zur Prüfung), gemergt (noch nicht live), live, unbekannt (GitHub nicht erreichbar) */
export type WishPullState = 'draft' | 'open' | 'merged' | 'live' | 'unknown'
export const WISH_PULL_LABEL: Record<WishPullState, string> = { draft: 'Entwurf', open: 'Offen', merged: 'Gemergt', live: 'Live', unknown: 'Unbekannt' }

/**
 * Was die einreichende Person über die Umsetzung erfährt (ohne PR-Nummern):
 * alle verknüpften PRs live → „live“, alle gemergt oder live → „ready“, sonst nichts.
 */
export function shipState(states: readonly WishPullState[]): 'live' | 'ready' | null {
  if (!states.length) return null
  if (states.every(s => s === 'live')) return 'live'
  if (states.every(s => s === 'live' || s === 'merged')) return 'ready'
  return null
}

/* ---------- Benachrichtigung ---------- */

export interface WishNotifyInput {
  kind: WishKind
  key: string
  title: string
  /** Stand nach dem Speichern */
  status: WishStatus
  statusChanged: boolean
  /** Kommentar an die Person (leer = keiner) */
  comment: string
  /** neue Dateien, die die Person sieht */
  publicFiles: number
  /** Text bei automatischer Umsetzung */
  shippedNote?: string
  /** weitere Änderungen, die die Person sieht (Titel, Bereich, Felder mit „Person sieht“), je Zeile */
  changes?: readonly string[]
  /** Ticket ist mit diesem Speichern in einen Warte-Stand gewechselt (Rückfrage an die Person) */
  asked?: boolean
  /** Ticket wartet (weiter) auf die Person */
  waiting?: boolean
}

/**
 * Höchstens EINE Systemnachricht je Speichern: Stand, Antwort und neue Dateien zusammen. Nichts für die Person
 * Sichtbares geändert (nur intern, Priorität, Zuständigkeit, PRs) → null.
 */
export function wishNotification(i: WishNotifyInput): { title: string, body: string } | null {
  const comment = i.comment.trim()
  const changes = i.changes ?? []
  if (!i.statusChanged && !comment && !i.publicFiles && !i.shippedNote && !changes.length && !i.asked) return null
  const lines = [`Stand: ${i.waiting || i.asked ? 'Wartet auf deine Antwort' : WISH_STATUS_LABEL[i.status]}`, ...changes]
  if (i.shippedNote) lines.push('', i.shippedNote)
  if (comment) lines.push('', comment)
  if (i.publicFiles) lines.push('', `+ ${i.publicFiles} ${i.publicFiles === 1 ? 'Datei' : 'Dateien'} im Ticket`)
  const head = i.asked ? 'Rückfrage an dich' : i.statusChanged || i.shippedNote ? WISH_STATUS_LABEL[i.status] : comment || i.publicFiles ? 'Neue Antwort' : 'Aktualisiert'
  return { title: `${i.key} „${i.title}“: ${head}`.slice(0, 160), body: lines.join('\n') }
}

/* ---------- Umgebung bei Fehlermeldungen ---------- */

/** Was ein BUG-Ticket über Browser und Bildschirm mitbringt (beim Einreichen erfasst, nur bei Fehlern) */
export interface WishClient {
  /** User-Agent des Browsers (gekürzt) */
  ua: string
  /** sichtbarer Bereich des Fensters in CSS-Pixeln */
  viewport: { w: number, h: number }
  /** ganzer Bildschirm in CSS-Pixeln */
  screen: { w: number, h: number }
  /** Pixelverhältnis (2 = Retina) */
  dpr: number
  touch: boolean
  /** Sprache des Browsers, z. B. de-DE */
  lang: string
  /** hell/dunkel laut System */
  dark: boolean | null
}

/** Browser, Version und Betriebssystem aus dem User-Agent, grob (reicht zum Nachstellen); Unbekanntes bleibt null */
export function parseUserAgent(raw: string): { browser: string | null, version: string | null, os: string | null, mobile: boolean } {
  // Nur einfache Muster ohne verschachtelte Wiederholung (Laufzeit linear), Länge begrenzt
  const ua = raw.slice(0, 500)
  const m = (re: RegExp) => re.exec(ua)?.[1] ?? null
  let browser: string | null = null
  let version: string | null = null
  const pick = (name: string, re: RegExp) => {
    const v = m(re)
    if (v && !browser) {
      browser = name
      version = v.split('.')[0]!
    }
  }
  pick('Edge', /Edg(?:A|iOS)?\/([\d.]+)/)
  pick('Opera', /(?:OPR|OPT)\/([\d.]+)/)
  pick('Samsung Internet', /SamsungBrowser\/([\d.]+)/)
  pick('Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/)
  pick('Chrome', /(?:Chrome|CriOS)\/([\d.]+)/)
  if (!browser && /Safari\//.test(ua)) pick('Safari', /Version\/([\d.]+)/)

  let os: string | null = null
  const ios = /iPhone|iPad|iPod/.test(ua) ? m(/ OS (\d+)[_ ]/) : null
  const android = m(/Android (\d+(?:\.\d+)?)/)
  if (ios) os = `iOS ${ios}`
  else if (android) os = `Android ${android}`
  else if (/Windows NT/.test(ua)) os = 'Windows'
  else if (/CrOS/.test(ua)) os = 'ChromeOS'
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS'
  else if (/Linux/.test(ua)) os = 'Linux'
  return { browser, version, os, mobile: /Mobi|iPhone/.test(ua) }
}

/** Kurzfassung für Ticket und Board: „Chrome 131 · Windows · Fenster 1440 × 900 · Bildschirm 2560 × 1440 @2x“ */
export function wishClientSummary(c: WishClient): string {
  const u = parseUserAgent(c.ua)
  const parts = [
    u.browser ? `${u.browser}${u.version ? ` ${u.version}` : ''}` : 'Browser unbekannt',
    u.os ?? 'System unbekannt',
    `Fenster ${c.viewport.w} × ${c.viewport.h}`,
    `Bildschirm ${c.screen.w} × ${c.screen.h}${c.dpr !== 1 ? ` @${Number(c.dpr.toFixed(2))}x` : ''}`,
  ]
  if (c.touch) parts.push('Touch')
  return parts.join(' · ')
}
