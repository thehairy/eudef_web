/**
 * Entwicklerportal › GitHub: Themen der Repos (Farbe je Repo), Eingaben prüfen und Verweise lesbar machen.
 * Das Portal-Repo kommt aus NUXT_GITHUB_REPO, weitere Repos (Mods, Server-Skripte …) trägt man im Portal ein.
 */

export const GITHUB_THEME_COLORS = ['blau', 'gruen', 'lila', 'tuerkis', 'rosa', 'gelb'] as const
export type GithubThemeColor = (typeof GITHUB_THEME_COLORS)[number]

/** Farbe je Thema: gut lesbar auf dunklem Grund (Text, Rand und Fläche leiten sich davon ab) */
export const GITHUB_THEME_HEX: Record<GithubThemeColor, string> = {
  blau: '#8db8e8',
  gruen: '#9cbf4a',
  lila: '#b4a5f8',
  tuerkis: '#4fd1e0',
  rosa: '#f58ba5',
  gelb: '#f2c14e',
}

export const GITHUB_THEME_LABELS: Record<GithubThemeColor, string> = {
  blau: 'Blau', gruen: 'Grün', lila: 'Lila', tuerkis: 'Türkis', rosa: 'Rosa', gelb: 'Gelb',
}

export function isGithubThemeColor(v: unknown): v is GithubThemeColor {
  return typeof v === 'string' && (GITHUB_THEME_COLORS as readonly string[]).includes(v)
}

/** Kennung des Portal-Repos in Listen und Filtern (weitere Repos: ihre ID als Text) */
export const PORTAL_REPO_KEY = 'portal'

/** Standard-Thema des Portal-Repos */
export const PORTAL_REPO_THEME = { theme: 'Portal', color: 'blau' as GithubThemeColor }

/**
 * „owner/name“ aus Eingabe oder Link (https://github.com/owner/name, auch mit .git oder Unterseite); null = ungültig.
 * GitHub erlaubt in Namen Buchstaben, Ziffern, „-“, „_“ und „.“.
 */
export function parseGithubRepo(input: string): string | null {
  let v = input.trim().slice(0, 300)
  const link = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)/i.exec(v)
  if (link) v = `${link[1]}/${link[2]}`
  // Schrägstriche am Ende ohne Regex abschneiden (ein /\/+$/ ist bei vielen „/“ quadratisch langsam)
  let end = v.length
  while (end > 0 && v[end - 1] === '/') end--
  v = v.slice(0, end)
  if (v.toLowerCase().endsWith('.git')) v = v.slice(0, -4)
  if (!/^[\w.-]{1,39}\/[\w.-]{1,100}$/.test(v)) return null
  if (v.split('/').some(p => p === '.' || p === '..')) return null
  return v
}

/** Zweignamen grob prüfen (leer erlaubt, wo optional); keine Leerzeichen, kein „..“, nicht mit „/“ am Rand */
export function isBranchName(v: string): boolean {
  return v.length <= 100 && /^[\w./-]+$/.test(v) && !v.includes('..') && !v.startsWith('/') && !v.endsWith('/') && !v.endsWith('.lock')
}

/** Anzeige eines Verweises: PR „#49“, Commit die ersten 7 Zeichen der SHA */
export function githubRefLabel(kind: 'pull' | 'commit', ref: string): string {
  return kind === 'pull' ? `#${ref}` : ref.slice(0, 7)
}
