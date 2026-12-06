import type { PermissionKey } from '@eudef/domain'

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
  { no: '03', label: 'Mitglieder', to: '/portal/mitglieder' },
  { no: '03.1', label: 'Organigramm', to: '/portal/organigramm', sub: true },
  { no: '03.2', label: 'Organisationseinheiten', to: '/portal/oes', sub: true },
  { no: '03.3', label: 'Beförderungen', to: '/portal/befoerderungen', sub: true, anyOf: ['promo.review', 'promo.direct', 'promo.approve'] },
  { no: '04', label: 'Mein Profil', to: '/portal/profil' },
  { no: '05', label: 'Lexikon & Technik', to: '/portal/lexikon' },
  { no: '05.1', label: 'Modset', to: '/portal/modset', sub: true },
  { no: '05.2', label: 'Skilltree', to: '/portal/skilltree', sub: true },
  {
    no: '06',
    label: 'Adminpanel',
    to: '/portal/admin',
    anyOf: ['slots.templates', 'catalog.edit', 'ranks.edit', 'sanctions.rules', 'org.edit', 'teamspeak.manage', 'landing.edit'],
    superuser: true,
    collapsible: true,
  },
  { no: '06.1', label: 'Slotvorlagen', to: '/portal/admin/slotvorlagen', sub: true, anyOf: ['slots.templates'] },
  { no: '06.2', label: 'Rollen & Bereiche', to: '/portal/admin/rollen', sub: true, anyOf: ['slots.templates'] },
  { no: '06.3', label: 'Karten & Loadouts', to: '/portal/admin/katalog', sub: true, anyOf: ['catalog.edit'] },
  { no: '06.4', label: 'Ränge & Beförderung', to: '/portal/admin/raenge', sub: true, anyOf: ['ranks.edit'] },
  { no: '06.5', label: 'Sanktionen', to: '/portal/admin/sanktionen', sub: true, anyOf: ['sanctions.rules'] },
  { no: '06.6', label: 'Organisation', to: '/portal/admin/organisation', sub: true, anyOf: ['org.edit'] },
  { no: '06.7', label: 'TeamSpeak', to: '/portal/admin/teamspeak', sub: true, anyOf: ['teamspeak.manage'] },
  { no: '06.8', label: 'Discord', to: '/portal/admin/discord', sub: true, superuser: true },
  { no: '06.9', label: 'Wünsche', to: '/portal/admin/wuensche', sub: true, superuser: true },
  { no: '06.10', label: 'Landingpage', to: '/portal/admin/landingpage', sub: true, anyOf: ['landing.edit'] },
  { no: '06.11', label: 'Briefing-Vorlagen', to: '/portal/admin/briefing-vorlagen', sub: true, anyOf: ['slots.templates'] },
  { no: '07', label: 'Changelog', to: '/portal/changelog' },
  { no: '07.1', label: 'GitHub-Changelog', to: '/portal/changelog/github', sub: true, superuser: true },
]

/** Filtert die Navigation nach den wirksamen Rechten. Der Server prüft unabhängig davon jede Aktion. */
export function visibleNav(items: PortalNavItem[], can: (key: PermissionKey) => boolean, isSuperuser: boolean): PortalNavItem[] {
  return items.filter((item) => {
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
