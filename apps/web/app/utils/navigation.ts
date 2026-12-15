import { adminGroupOf, arrangeNav, navPathBlocked, PORTAL_NAV, type FeatureKey, type PermissionKey, type PortalNavGroup, type PortalNavItem } from '@eudef/domain'

export { PORTAL_NAV, type PortalNavGroup, type PortalNavItem }

/**
 * Entwicklerportal (/entwickler), nur für Superuser: eigene Seitenleiste, getrennt vom Einsatzportal.
 * Nummern wie im Mockup (07.12.2026); weitere Seiten (Deploy, Jobs, Fehlerprotokoll …) folgen.
 */
export const DEV_NAV: PortalNavItem[] = [
  { no: '01', label: 'Übersicht', to: '/entwickler' },
  { no: '02', label: 'Deploy', to: '/entwickler/deploy' },
  { no: '03', label: 'GitHub', to: '/entwickler/github' },
  { no: '04', label: 'Jobs', to: '/entwickler/jobs' },
  { no: '05', label: 'Fehlerprotokoll', to: '/entwickler/fehler' },
  { no: '06', label: 'Datenbank', to: '/entwickler/datenbank' },
  { no: '07', label: 'Feature-Schalter', to: '/entwickler/schalter' },
  { no: '08', label: 'Als Mitglied ansehen', to: '/entwickler/ansicht' },
  { no: '09', label: 'Tickets', to: '/entwickler/tickets' },
  { no: '10', label: 'Rechenregeln', to: '/entwickler/rechenregeln' },
  { no: '11', label: 'Im Portal', to: '/entwickler/im-portal' },
]

/** Filtert die Navigation nach den wirksamen Rechten. Der Server prüft unabhängig davon jede Aktion. */
export function visibleNav(items: PortalNavItem[], can: (key: PermissionKey) => boolean, isSuperuser: boolean, feature: (key: FeatureKey) => boolean = () => true): PortalNavItem[] {
  return items.filter((item) => {
    if (item.feature && !feature(item.feature)) return false
    if (!item.anyOf && !item.superuser) return true
    if (item.superuser && isSuperuser) return true
    return (item.anyOf ?? []).some(can)
  })
}

/** Fasst einklappbare Punkte mit ihren direkt folgenden Unterpunkten zusammen; alle anderen bleiben einzeln. */
export function groupNav(items: PortalNavItem[]): PortalNavGroup[] {
  const groups: PortalNavGroup[] = []
  for (const item of items) {
    const last = groups.at(-1)
    if (item.sub && last?.item.collapsible) last.children.push(item)
    else groups.push({ item, children: [] })
  }
  return groups
}

/** Navigation einer Person laut /api/auth/me (Adminpanel › Portal & Rechte › Navigation) */
export interface ViewerNavState {
  order: string[]
  labels: Record<string, string>
  hidden: string[]
  blocked: string[]
}

/** Reihenfolge, Nummern und Bezeichnungen anwenden, Ausgeblendetes weglassen; Rechte filtert danach visibleNav */
export function arrangePortalNav(items: PortalNavItem[], nav: ViewerNavState | null | undefined): PortalNavItem[] {
  if (!nav) return items
  const items2 = Object.fromEntries(Object.entries(nav.labels).map(([to, label]) => [to, { label }]))
  const hidden = new Set(nav.hidden)
  return arrangeNav(items, { order: nav.order, items: items2 })
    .filter(i => !hidden.has(i.to))
    .map(({ visibility: _v, defaultLabel: _d, ...i }) => i)
}

/** Darf diese Seite nicht geöffnet werden? Seiten des Adminpanels zählen zu ihrem Bereich (06.x). */
export function portalPathBlocked(path: string, nav: ViewerNavState | null | undefined): boolean {
  if (!nav?.blocked.length) return false
  if (navPathBlocked(path, nav.blocked)) return true
  const seg = path.split('/')[3]
  const group = path.startsWith('/portal/admin/') && seg ? adminGroupOf(seg) : null
  return !!group && navPathBlocked(`/portal/admin/${group}`, nav.blocked)
}
