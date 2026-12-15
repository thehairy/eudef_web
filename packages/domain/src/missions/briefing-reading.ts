/*
 * Eigenes Modul, damit briefing.ts und briefing-blocks.ts sich nicht gegenseitig zur Laufzeit importieren
 * (Zyklus → „Cannot access … before initialization“ im gebündelten Portal).
 */

/*
 * Further Reading (WUN-60): Links mit Titel unter dem Befehl, z. B. auf ein PDF in der EUDEF-Cloud oder ein Google-Dokument.
 * Erlaubt sind nur https-Adressen auf cloud.eudef.eu sowie google.com und seinen Unterdomains (docs., drive., …).
 */
export interface BriefingLink { title: string, url: string }

export const READING_MAX_LINKS = 20
export const READING_HOSTS_TEXT = 'cloud.eudef.eu oder *.google.com'

/** Darf der Host verlinkt werden? cloud.eudef.eu genau, google.com samt Unterdomains */
export function readingHostAllowed(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '')
  return h === 'cloud.eudef.eu' || h === 'google.com' || h.endsWith('.google.com')
}

/** Fehlertext für eine Adresse, '' = in Ordnung */
export function readingLinkError(url: string): string {
  const raw = url.trim()
  if (!raw) return 'Bitte eine Adresse eintragen.'
  let u: URL
  try {
    u = new URL(raw)
  }
  catch {
    return 'Keine gültige Adresse (mit https:// beginnen).'
  }
  if (u.protocol !== 'https:') return 'Nur https-Adressen.'
  if (u.username || u.password) return 'Adressen mit Zugangsdaten sind nicht erlaubt.'
  if (!readingHostAllowed(u.hostname)) return `Nur Links auf ${READING_HOSTS_TEXT}.`
  return ''
}

/** Prüfung beim Speichern: Fehler je Zeile („Link 2: …“); ganz leere Zeilen zählen nicht */
export function briefingReadingErrors(v: unknown): string[] {
  if (v === undefined || v === null) return []
  if (!Array.isArray(v)) return ['Further Reading: ungültige Angaben.']
  const out: string[] = []
  if (v.length > READING_MAX_LINKS) out.push(`Further Reading: höchstens ${READING_MAX_LINKS} Links.`)
  v.slice(0, READING_MAX_LINKS).forEach((x, i) => {
    const o = (x ?? {}) as Record<string, unknown>
    const url = typeof o.url === 'string' ? o.url : ''
    const title = typeof o.title === 'string' ? o.title : ''
    if (!url.trim() && !title.trim()) return
    const e = readingLinkError(url)
    if (e) out.push(`Further Reading, Link ${i + 1}: ${e}`)
  })
  return out
}

/** Nur gültige Links behalten; ohne Titel gilt der Host als Titel */
export function normalizeReading(v: unknown): BriefingLink[] {
  if (!Array.isArray(v)) return []
  const out: BriefingLink[] = []
  for (const x of v.slice(0, READING_MAX_LINKS)) {
    const o = (x ?? {}) as Record<string, unknown>
    const url = typeof o.url === 'string' ? o.url.trim().slice(0, 2000) : ''
    if (readingLinkError(url)) continue
    const u = new URL(url)
    const title = (typeof o.title === 'string' ? o.title.trim().slice(0, 200) : '') || u.hostname
    out.push({ title, url: u.href })
  }
  return out
}
