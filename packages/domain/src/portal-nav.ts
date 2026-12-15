/**
 * Navigation des Einsatzportals anpassen (Adminpanel › Portal & Rechte › Navigation, nur Superuser; Wunsch thehairy
 * 15.12.2026): Reihenfolge, Bezeichnung und wer einen Punkt sieht. Die Punkte selbst legt der Code fest (PORTAL_NAV),
 * gespeichert wird nur die Abweichung (setting `portalNav`). Nummern ergeben sich aus der Reihenfolge.
 * Sichtbarkeit schränkt nur ein: Rechte und Feature-Schalter gelten weiter zusätzlich.
 */

import { trimTrailingSlashes } from './access.ts'
import type { FeatureKey } from './feature-flags.ts'
import { ADMIN_GROUPS, adminGroupPermissions } from './organisation.ts'
import type { PermissionKey } from './permissions.ts'

export interface PortalNavItem {
  /** Kennziffer wie in der Funktionsdokumentation */
  no: string
  label: string
  to: string
  /** Unterpunkt (eingerückt) */
  sub?: boolean
  /** Sichtbar nur mit einer dieser Funktionen; leer = alle */
  anyOf?: PermissionKey[]
  /** Nur Superuser */
  superuser?: boolean
  /** Unterpunkte (die folgenden sub-Einträge) ein- und ausklappbar, standardmäßig eingeklappt */
  collapsible?: boolean
  /** Nur mit diesem Feature-Schalter (Entwicklerportal › 07 Feature-Schalter) */
  feature?: FeatureKey
}

export interface PortalNavGroup {
  item: PortalNavItem
  children: PortalNavItem[]
}

/** Navigation im Portal laut Funktionsdokumentation (Stand 04.12.2026). Ausgeblendet, nicht deaktiviert. */
export const PORTAL_NAV: PortalNavItem[] = [
  { no: '01', label: 'Dashboard', to: '/portal' },
  { no: '02', label: 'Missionen', to: '/portal/missionen' },
  { no: '02.1', label: 'Meine Vorlagen', to: '/portal/vorlagen', sub: true, anyOf: ['slots.own'] },
  /* Missionsdauer und AAR-Statistik für alle (bis 08.12.2026 Adminpanel › Missionen › AAR-Statistik) */
  { no: '02.2', label: 'Statistik', to: '/portal/statistik', sub: true },
  /* WUN-49: Kalender zur Missionsvorplanung (alle sehen Genehmigtes und Missionen) */
  { no: '02.3', label: 'Kalender', to: '/portal/kalender', sub: true },
  { no: '03', label: 'Mitglieder', to: '/portal/mitglieder' },
  { no: '03.1', label: 'Organigramm', to: '/portal/organigramm', sub: true },
  { no: '03.2', label: 'Organisationseinheiten', to: '/portal/oes', sub: true },
  { no: '03.3', label: 'Beförderungen', to: '/portal/befoerderungen', sub: true, anyOf: ['promo.review', 'promo.direct', 'promo.approve'] },
  { no: '04', label: 'Mein Profil', to: '/portal/profil' },
  { no: '05', label: 'Lexikon & Technik', to: '/portal/lexikon' },
  { no: '05.1', label: 'Modset', to: '/portal/modset', sub: true },
  { no: '05.2', label: 'Skilltree', to: '/portal/skilltree', sub: true },
  /* Arsenale je Rolle: wer bekommt was im Arsenal (Wunsch 15.12.2026) */
  { no: '05.3', label: 'Arsenal', to: '/portal/arsenal', sub: true, feature: 'arsenal.roles' },
  {
    no: '06',
    label: 'Adminpanel',
    to: '/portal/admin',
    anyOf: ADMIN_GROUPS.flatMap(g => adminGroupPermissions(g.key)),
    superuser: true,
    collapsible: true,
  },
  // Bereiche des Adminpanels; ihre Seiten stehen oben als Reiter (AdminTabs)
  ...ADMIN_GROUPS.map(g => ({ no: g.no, label: g.label, to: `/portal/admin/${g.key}`, sub: true, anyOf: adminGroupPermissions(g.key), superuser: true })),
  { no: '07', label: 'Changelog', to: '/portal/changelog' },
  // Der GitHub-Changelog (bisher 07.1) steht jetzt im Entwicklerportal unter 03 GitHub
  { no: '07.1', label: 'Redaktion', to: '/portal/changelog/redaktion', sub: true, anyOf: ['changelog.edit'] },
  // Punkteshop (bis zum Start hinter Feature-Schaltern)
  { no: '08', label: 'Shop', to: '/portal/shop', feature: 'shop.catalog' },
  { no: '08.1', label: 'Meine Bibliothek', to: '/portal/bibliothek', sub: true, feature: 'shop.credits' },
  // WUN-51: allgemeine Wünsche an Clan und Server ohne Ticket
  { no: '09', label: 'Wunschwand', to: '/portal/wunschwand', feature: 'portal.wunschwand' },
]

export const PORTAL_NAV_SETTING = 'portalNav'

/** Wer einen Punkt sieht: alle (nach Rechten) · Tester und Superuser · nur Superuser · niemand (ausgeblendet) */
export const NAV_VISIBILITIES = ['all', 'test', 'su', 'off'] as const
export type NavVisibility = (typeof NAV_VISIBILITIES)[number]

export const NAV_VISIBILITY_LABEL: Record<NavVisibility, string> = {
  all: 'Alle',
  test: 'Superuser + Tester',
  su: 'Nur Superuser',
  off: 'Ausgeblendet',
}

export const NAV_VISIBILITY_HINT: Record<NavVisibility, string> = {
  all: 'Wie bisher: jeder mit den nötigen Rechten.',
  test: 'Superuser und die Tester-Liste (Entwicklerportal › Feature-Schalter).',
  su: 'Nur Superuser.',
  off: 'Steht für niemanden in der Navigation; Superuser erreichen die Seite weiter über den Link.',
}

/** Punkte, die sich nicht einschränken lassen (sonst landet man nach dem Login im Nichts) */
export const NAV_ALWAYS_VISIBLE = ['/portal'] as const

export const NAV_LABEL_MAX = 40

export interface NavItemOverride {
  label?: string
  visibility?: NavVisibility
}

export interface PortalNavSettings {
  /** Pfade in gewünschter Reihenfolge; fehlende Punkte behalten ihren Platz aus dem Code (hinten angehängt) */
  order: string[]
  items: Record<string, NavItemOverride>
}

export const emptyPortalNavSettings = (): PortalNavSettings => ({ order: [], items: {} })

/** Mindestform eines Navigationspunkts (PORTAL_NAV im Web) */
export interface NavEntry {
  no: string
  label: string
  to: string
  sub?: boolean
}

/** Gespeicherten Wert bereinigen: nur bekannte Pfade, keine leeren Bezeichnungen, nur gültige Stufen */
export function normalizePortalNavSettings(raw: unknown, known: readonly string[]): PortalNavSettings {
  const out = emptyPortalNavSettings()
  if (!raw || typeof raw !== 'object') return out
  const r = raw as { order?: unknown, items?: unknown }
  const knownSet = new Set(known)
  if (Array.isArray(r.order)) {
    for (const p of r.order) if (typeof p === 'string' && knownSet.has(p) && !out.order.includes(p)) out.order.push(p)
  }
  if (r.items && typeof r.items === 'object') {
    for (const [to, v] of Object.entries(r.items as Record<string, unknown>)) {
      if (!knownSet.has(to) || !v || typeof v !== 'object') continue
      const o = v as { label?: unknown, visibility?: unknown }
      const item: NavItemOverride = {}
      const label = typeof o.label === 'string' ? o.label.trim().slice(0, NAV_LABEL_MAX) : ''
      if (label) item.label = label
      if (typeof o.visibility === 'string' && (NAV_VISIBILITIES as readonly string[]).includes(o.visibility) && o.visibility !== 'all'
        && !(NAV_ALWAYS_VISIBLE as readonly string[]).includes(to)) item.visibility = o.visibility as NavVisibility
      if (item.label || item.visibility) out.items[to] = item
    }
  }
  return out
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

/**
 * Wendet Reihenfolge und Bezeichnungen an. Ein Hauptpunkt zieht seine Unterpunkte mit, Unterpunkte bleiben unter
 * ihrem Hauptpunkt. Nummern werden neu vergeben (01, 02, 02.1 …); ohne Änderung entsprechen sie dem Code.
 */
export function arrangeNav<T extends NavEntry>(items: readonly T[], settings: PortalNavSettings): (T & { visibility: NavVisibility, defaultLabel: string })[] {
  const blocks: { head: T, subs: T[] }[] = []
  for (const it of items) {
    const last = blocks.at(-1)
    if (it.sub && last) last.subs.push(it)
    else blocks.push({ head: it, subs: [] })
  }
  const rank = (to: string, fallback: number) => {
    const i = settings.order.indexOf(to)
    return i === -1 ? settings.order.length + fallback : i
  }
  const sortBy = <X extends { to: string }>(xs: X[]) => xs.map((x, i) => ({ x, r: rank(x.to, i) })).sort((a, b) => a.r - b.r).map(e => e.x)
  const heads = sortBy(blocks.map(b => b.head))
  const out: (T & { visibility: NavVisibility, defaultLabel: string })[] = []
  heads.forEach((head, i) => {
    const block = blocks.find(b => b.head === head)!
    const no = pad(i + 1)
    const decorate = (it: T, num: string) => ({
      ...it,
      no: num,
      defaultLabel: it.label,
      label: settings.items[it.to]?.label ?? it.label,
      visibility: settings.items[it.to]?.visibility ?? 'all',
    })
    out.push(decorate(head, no))
    sortBy(block.subs).forEach((sub, j) => out.push(decorate(sub, `${no}.${j + 1}`)))
  })
  return out
}

/** Sieht diese Person einen Punkt in dieser Stufe? (Rechte prüft der Aufrufer zusätzlich) */
export function navVisibilityAllows(v: NavVisibility, viewer: { isSuperuser: boolean, isTester: boolean }): boolean {
  switch (v) {
    case 'all': return true
    case 'test': return viewer.isSuperuser || viewer.isTester
    case 'su': return viewer.isSuperuser
    case 'off': return false
  }
}

/**
 * Pfade, deren Seiten diese Person nicht öffnen darf (Stufe Tester/Superuser, die sie nicht erfüllt). Ein gesperrter
 * Hauptpunkt sperrt seine Unterpunkte mit. „Ausgeblendet“ sperrt nur Nicht-Superuser (Superuser kommen per Link hin).
 */
export function blockedNavPaths(arranged: readonly (NavEntry & { visibility: NavVisibility })[], viewer: { isSuperuser: boolean, isTester: boolean }): string[] {
  const out: string[] = []
  let headBlocked = false
  for (const it of arranged) {
    const own = it.visibility === 'off' ? !viewer.isSuperuser : !navVisibilityAllows(it.visibility, viewer)
    const blocked = own || (!!it.sub && headBlocked)
    if (!it.sub) headBlocked = own
    if (blocked) out.push(it.to)
  }
  return out
}

/** Gehört dieser Pfad (oder eine Seite darunter) zu einem gesperrten Punkt? „/portal“ selbst nie. */
export function navPathBlocked(path: string, blocked: readonly string[]): boolean {
  const p = trimTrailingSlashes(path) || '/'
  return blocked.some(b => b !== '/portal' && (p === b || p.startsWith(`${b}/`)))
}
