/**
 * 07 Changelog als Ausgaben mit Punkten (Patchnotes). Ein Punkt hat eine Art (Neu, Verbessert, Behoben, Entfällt),
 * einen Bereich (freier Text mit Vorschlägen), eine Sichtbarkeit und die PRs, aus denen er stammt.
 * Text kennt nur wenig Formatierung: **fett**, *kursiv* und [Text](Adresse) mit https:// oder einer Portal-Seite (/portal/…).
 * Diese Datei kennt nur Regeln, keine Datenbank.
 */

export const CHANGELOG_TYPES = ['new', 'improved', 'fixed', 'removed'] as const
export type ChangelogType = (typeof CHANGELOG_TYPES)[number]
export const CHANGELOG_TYPE_LABELS: Record<ChangelogType, string> = { new: 'Neu', improved: 'Verbessert', fixed: 'Behoben', removed: 'Entfällt' }

/** Wer einen Punkt sieht: alle, wer das Adminpanel öffnen darf (irgendeine Seite darin), nur Superuser */
export const CHANGELOG_VISIBILITY = ['all', 'admin', 'superuser'] as const
export type ChangelogVisibility = (typeof CHANGELOG_VISIBILITY)[number]
export const CHANGELOG_VISIBILITY_LABELS: Record<ChangelogVisibility, string> = { all: 'Alle', admin: 'Adminpanel', superuser: 'Superuser' }

/** Vorschläge für den Bereich; eigene Bereiche sind erlaubt */
export const CHANGELOG_AREAS = ['Portal', 'Dashboard', 'Missionen', 'Mitglieder', 'Profil', 'Lexikon & Technik', 'Modset', 'Adminpanel', 'Discord', 'TeamSpeak'] as const

export const CHANGELOG_LIMITS = { title: 160, summary: 300, area: 40, text: 2000, items: 60 } as const

export interface ChangelogItem {
  type: ChangelogType
  area: string
  text: string
  visibility: ChangelogVisibility
  /** Nummern der Pull Requests im Portal-Repo, aus denen der Punkt stammt (Eingang) */
  prs: number[]
  /** Änderungen aus weiteren Repos (IDs aus github_change), z. B. Mods oder Server-Skripte */
  changes: number[]
  /** Optionales Bild (Schlüssel aus upload, Art changelog) */
  image: string | null
}

/** Schlüssel eines Changelog-Bilds: 32 Hex-Zeichen */
export function isChangelogImageKey(v: unknown): v is string {
  return typeof v === 'string' && /^[a-f0-9]{32}$/.test(v)
}

const isType = (v: unknown): v is ChangelogType => CHANGELOG_TYPES.includes(v as ChangelogType)
const isVisibility = (v: unknown): v is ChangelogVisibility => CHANGELOG_VISIBILITY.includes(v as ChangelogVisibility)

/**
 * Punkte aus der Datenbank. Frühere Einträge speicherten nur Textzeilen und Tags: Sie werden zu „Neu“ im ersten Tag
 * (sonst „Portal“), sichtbar für alle.
 */
function positiveInts(v: unknown): number[] {
  return Array.isArray(v) ? [...new Set(v.filter((n): n is number => Number.isInteger(n) && (n as number) > 0))] : []
}

export function normalizeChangelogItems(raw: unknown, legacyTags: readonly string[] = []): ChangelogItem[] {
  if (!Array.isArray(raw)) return []
  const fallbackArea = legacyTags.find(t => t.trim())?.trim().slice(0, CHANGELOG_LIMITS.area) || 'Portal'
  const out: ChangelogItem[] = []
  for (const x of raw) {
    if (typeof x === 'string') {
      if (x.trim()) out.push({ type: 'new', area: fallbackArea, text: x.trim(), visibility: 'all', prs: [], changes: [], image: null })
      continue
    }
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    const text = typeof o.text === 'string' ? o.text.trim() : ''
    if (!text) continue
    out.push({
      type: isType(o.type) ? o.type : 'new',
      area: (typeof o.area === 'string' && o.area.trim() ? o.area.trim() : fallbackArea).slice(0, CHANGELOG_LIMITS.area),
      text,
      visibility: isVisibility(o.visibility) ? o.visibility : 'all',
      prs: positiveInts(o.prs),
      changes: positiveInts(o.changes),
      image: isChangelogImageKey(o.image) ? o.image : null,
    })
  }
  return out
}

export interface ChangelogViewer {
  /** Darf irgendeine Seite des Adminpanels öffnen */
  admin: boolean
  superuser: boolean
}

export function canSeeChangelogItem(visibility: ChangelogVisibility, viewer: ChangelogViewer): boolean {
  if (visibility === 'all') return true
  if (visibility === 'admin') return viewer.admin || viewer.superuser
  return viewer.superuser
}

/** Punkte in der Lesereihenfolge: Neu, Verbessert, Behoben, Entfällt; innerhalb einer Art wie eingegeben */
export function sortChangelogItems<T extends { type: ChangelogType }>(items: readonly T[]): T[] {
  return items.map((it, i) => ({ it, i }))
    .sort((a, b) => CHANGELOG_TYPES.indexOf(a.it.type) - CHANGELOG_TYPES.indexOf(b.it.type) || a.i - b.i)
    .map(x => x.it)
}

/** Die engste Sichtbarkeit, die alle Punkte erreicht (für Glocke und Discord) */
export function widestVisibility(items: readonly { visibility: ChangelogVisibility }[]): ChangelogVisibility | null {
  if (!items.length) return null
  if (items.some(i => i.visibility === 'all')) return 'all'
  if (items.some(i => i.visibility === 'admin')) return 'admin'
  return 'superuser'
}

/* ---------- Formatierung ---------- */

export type InlineToken
  = | { kind: 'text', text: string }
    | { kind: 'bold', text: string }
    | { kind: 'italic', text: string }
    | { kind: 'link', text: string, href: string }

/** Erlaubte Ziele: https://… oder eine Seite im Portal (/portal/…); alles andere bleibt Text */
export function safeChangelogHref(href: string): string | null {
  const h = href.trim()
  if (h.startsWith('https://') && !/\s/.test(h)) return h
  if (h.startsWith('/portal') && !h.startsWith('//') && !/[\s\\]/.test(h)) return h
  return null
}

/**
 * Zerlegt einen Punkt in Text, **fett**, *kursiv* und [Links](…). Zeichenweise statt mit Regex (keine Rückverfolgung).
 * Was nicht geschlossen wird, bleibt normaler Text.
 */
export function parseChangelogInline(text: string): InlineToken[] {
  const out: InlineToken[] = []
  let buf = ''
  const flush = () => {
    if (buf) out.push({ kind: 'text', text: buf })
    buf = ''
  }
  let i = 0
  while (i < text.length) {
    if (text.startsWith('**', i)) {
      const end = text.indexOf('**', i + 2)
      if (end > i + 2) {
        flush()
        out.push({ kind: 'bold', text: text.slice(i + 2, end) })
        i = end + 2
        continue
      }
      buf += '**'
      i += 2
      continue
    }
    else if (text[i] === '*') {
      const end = text.indexOf('*', i + 1)
      const inner = end > i + 1 ? text.slice(i + 1, end) : ''
      if (inner && inner.trim() === inner && text[end + 1] !== '*') {
        flush()
        out.push({ kind: 'italic', text: text.slice(i + 1, end) })
        i = end + 1
        continue
      }
    }
    else if (text[i] === '[') {
      const close = text.indexOf('](', i + 1)
      const nl = text.indexOf('\n', i + 1)
      const end = close > i ? text.indexOf(')', close + 2) : -1
      if (close > i + 1 && end > close + 2 && (nl === -1 || nl > end)) {
        const href = safeChangelogHref(text.slice(close + 2, end))
        if (href) {
          flush()
          out.push({ kind: 'link', text: text.slice(i + 1, close), href })
          i = end + 1
          continue
        }
      }
    }
    buf += text[i]
    i++
  }
  flush()
  return out
}

/** Reiner Text ohne Formatierungszeichen (Suche, Glocke) */
export function changelogPlainText(text: string): string {
  return parseChangelogInline(text).map(t => t.text).join('')
}

/** Für Discord: Formatierung bleibt (Discord kennt sie), Portal-Links werden absolut */
export function changelogDiscordText(text: string, siteUrl: string): string {
  // Schrägstriche am Ende ohne Regex abschneiden (kein Backtracking bei langen „////“-Folgen)
  let end = siteUrl.length
  while (end > 0 && siteUrl[end - 1] === '/') end--
  const base = siteUrl.slice(0, end)
  return parseChangelogInline(text).map((t) => {
    if (t.kind === 'bold') return `**${t.text}**`
    if (t.kind === 'italic') return `*${t.text}*`
    if (t.kind === 'link') {
      const href = t.href.startsWith('/') ? (base ? `${base}${t.href}` : '') : t.href
      return href ? `[${t.text}](${href})` : t.text
    }
    return t.text
  }).join('')
}

/* ---------- Ausgaben ---------- */

/** Nächste Ausgabe im Monat des Tages: „2026.12-4“, wenn es im Dezember schon -1 bis -3 gibt */
export function nextChangelogEdition(isoDay: string, existing: readonly (string | null)[]): string {
  const prefix = `${isoDay.slice(0, 4)}.${isoDay.slice(5, 7)}-`
  let max = 0
  for (const e of existing) {
    if (!e?.startsWith(prefix)) continue
    const n = Number(e.slice(prefix.length))
    if (Number.isInteger(n) && n > max) max = n
  }
  return `${prefix}${max + 1}`
}

/* ---------- Eingang aus GitHub ---------- */

export interface PrBlock {
  kind: 'h' | 'li' | 'p'
  text: string
}

export interface PrSuggestion {
  type: ChangelogType
  area: string
  visibility: ChangelogVisibility
  text: string
  /** true = Text kam aus dem Abschnitt „Für Mitglieder“ der PR-Beschreibung */
  fromSection: boolean
  /** Abschnitt sagt „intern“ (z. B. nur Tests oder Doku) */
  internal: boolean
}

const norm = (s: string) => s.trim().toLowerCase()

function typeFromWord(w: string): ChangelogType | null {
  const v = norm(w)
  if (v.startsWith('neu')) return 'new'
  if (v.startsWith('verbess')) return 'improved'
  if (v.startsWith('behob') || v.startsWith('fix')) return 'fixed'
  if (v.startsWith('entf')) return 'removed'
  return null
}

function visibilityFromWord(w: string): ChangelogVisibility | null {
  const v = norm(w)
  if (v.startsWith('alle')) return 'all'
  if (v.startsWith('admin') || v.startsWith('leitung')) return 'admin'
  if (v.startsWith('superuser')) return 'superuser'
  return null
}

/** Art aus dem PR-Titel raten: Fehlerbehebungen und Entfernungen erkennen, sonst „Neu“ */
export function guessChangelogType(title: string): ChangelogType {
  const t = ` ${norm(title)} `
  if ([' fix', 'bug', 'behoben', 'fehler', 'repariert', 'korrigiert'].some(k => t.includes(k))) return 'fixed'
  if ([' entfernt', ' entfällt', ' remove'].some(k => t.includes(k))) return 'removed'
  if ([' besser', 'verbessert', ' schneller', ' übersichtlicher'].some(k => t.includes(k))) return 'improved'
  return 'new'
}

/** Bereich aus dem PR-Titel: Vorsilbe vor dem Doppelpunkt, wenn sie ein bekannter Bereich ist, sonst „Portal“ */
export function guessChangelogArea(title: string): string {
  const colon = title.indexOf(':')
  if (colon > 0) {
    const head = norm(title.slice(0, colon))
    const hit = CHANGELOG_AREAS.find(a => norm(a) === head)
    if (hit) return hit
  }
  return 'Portal'
}

/**
 * Vorschlag für den Eingang aus PR-Titel und -Beschreibung. Steht in der Beschreibung ein Abschnitt „Für Mitglieder“,
 * kommt der Text daraus; Zeilen wie „Art: Behoben“, „Bereich: Missionen“, „Sichtbar: Adminpanel“ oder „intern“ steuern
 * die Felder. Ohne Abschnitt: PR-Titel, Art und Bereich geraten.
 */
export function suggestFromPr(title: string, body: readonly PrBlock[]): PrSuggestion {
  const s: PrSuggestion = { type: guessChangelogType(title), area: guessChangelogArea(title), visibility: 'all', text: title.trim(), fromSection: false, internal: false }
  const start = body.findIndex(b => b.kind === 'h' && norm(b.text).startsWith('für mitglieder'))
  if (start < 0) return s
  const lines: string[] = []
  for (const b of body.slice(start + 1)) {
    if (b.kind === 'h') break
    const colon = b.text.indexOf(':')
    const key = colon > 0 ? norm(b.text.slice(0, colon)) : ''
    const val = colon > 0 ? b.text.slice(colon + 1).trim() : ''
    if (key === 'art' && typeFromWord(val)) s.type = typeFromWord(val)!
    else if (key === 'bereich' && val) s.area = val.slice(0, CHANGELOG_LIMITS.area)
    else if ((key === 'sichtbar' || key === 'sichtbarkeit') && visibilityFromWord(val)) s.visibility = visibilityFromWord(val)!
    else if (/^(intern|keine?|nichts|—|-)\.?$/.test(norm(b.text))) s.internal = true
    else if (b.text.trim()) lines.push(b.text.trim())
  }
  if (lines.length) {
    s.text = lines.join(' ').slice(0, CHANGELOG_LIMITS.text)
    s.fromSection = true
  }
  else if (s.internal) {
    s.fromSection = true
  }
  return s
}
