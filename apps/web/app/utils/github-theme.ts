import { GITHUB_THEME_HEX, type GithubThemeColor, isGithubThemeColor } from '@eudef/domain'

/** Farbe eines Repo-Themas (unbekannt = Türkis) */
export function themeHex(color: string): string {
  return GITHUB_THEME_HEX[isGithubThemeColor(color) ? color as GithubThemeColor : 'tuerkis']
}
