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
}

/** Navigation im Portal laut Funktionsdokumentation (Stand 04.12.2026). Ausgeblendet, nicht deaktiviert. */
export const PORTAL_NAV: PortalNavItem[] = [
  { no: '01', label: 'Dashboard', to: '/portal' },
  { no: '02', label: 'Missionen', to: '/portal/missionen' },
  { no: '02.1', label: 'Meine Vorlagen', to: '/portal/vorlagen', sub: true, anyOf: ['slots.own'] },
  { no: '03', label: 'Mitglieder', to: '/portal/mitglieder' },
  { no: '03.1', label: 'Organigramm', to: '/portal/organigramm', sub: true },
  { no: '03.2', label: 'Organisationseinheiten', to: '/portal/oes', sub: true },
  { no: '04', label: 'Mein Profil', to: '/portal/profil' },
  { no: '05', label: 'Lexikon & Technik', to: '/portal/lexikon' },
  { no: '05.1', label: 'Modset', to: '/portal/modset', sub: true },
  {
    no: '06',
    label: 'Adminpanel',
    to: '/portal/admin',
    anyOf: ['slots.templates', 'catalog.edit', 'ranks.edit', 'sanctions.rules', 'org.edit'],
    superuser: true,
  },
  { no: '07', label: 'Changelog', to: '/portal/changelog' },
]

/** Filtert die Navigation nach den wirksamen Rechten. Der Server prüft unabhängig davon jede Aktion. */
export function visibleNav(items: PortalNavItem[], can: (key: PermissionKey) => boolean, isSuperuser: boolean): PortalNavItem[] {
  return items.filter((item) => {
    if (!item.anyOf && !item.superuser) return true
    if (item.superuser && isSuperuser) return true
    return (item.anyOf ?? []).some(can)
  })
}
