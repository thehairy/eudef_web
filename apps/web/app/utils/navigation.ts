import { ADMIN_GROUPS, adminGroupPermissions, type FeatureKey, type PermissionKey } from '@eudef/domain'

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
