/*
 * Entwicklerportal › 11 Im Portal: gespeicherten Pfad als Ort lesbar machen, mit den Nummern aus der Navigation
 * („02 Missionen › Op Nordwind“, „06 Adminpanel › 06.1 Missionen › Presets“). Personalakten anderer bleiben
 * „Personalakte (anderes Mitglied)“, weil der Pfad nur :id trägt.
 */
import { ADMIN_AREAS, ADMIN_GROUPS, presenceMissionId } from '@eudef/domain'
import { DEV_NAV, PORTAL_NAV } from './navigation'

export interface PlaceCrumb { no: string, label: string, priv?: boolean }

const EXTRA: Record<string, PlaceCrumb[]> = {
  '/portal/missionen/neu': [{ no: '02', label: 'Missionen' }, { no: '', label: 'Neue Mission' }],
  '/portal/mitglieder/:id': [{ no: '03', label: 'Mitglieder' }, { no: '', label: 'Personalakte (anderes Mitglied)', priv: true }],
  '/portal/konto': [{ no: '', label: 'Konto & Datenschutz' }],
  '/portal/benachrichtigungen': [{ no: '', label: 'Benachrichtigungen' }],
  '/portal/feedback': [{ no: '', label: 'Feedback & Wünsche' }],
  '/portal/status': [{ no: '', label: 'Serverstatus' }],
  '/portal/freischaltung': [{ no: '', label: 'Freischaltung' }],
  '/portal/gesperrt': [{ no: '', label: 'Gesperrt' }],
}

export function placeCrumbs(path: string, missions: Record<number, string> = {}): PlaceCrumb[] {
  const mid = presenceMissionId(path)
  if (mid != null) return [{ no: '02', label: 'Missionen' }, { no: '', label: missions[mid] ?? `Mission ${mid}` }]
  if (EXTRA[path]) return EXTRA[path]
  const dev = DEV_NAV.find(n => n.to === path)
  if (dev) return [{ no: '', label: 'Entwicklerportal' }, { no: dev.no, label: dev.label }]
  if (path.startsWith('/entwickler')) return [{ no: '', label: 'Entwicklerportal' }]
  const admin = /^\/portal\/admin\/([\w-]+)/.exec(path)?.[1]
  if (admin) {
    const area = ADMIN_AREAS.find(a => a.key === admin)
    const group = ADMIN_GROUPS.find(g => g.key === (area?.group ?? admin))
    const out: PlaceCrumb[] = [{ no: '06', label: 'Adminpanel' }]
    if (group) out.push({ no: group.no, label: group.label })
    if (area && area.label !== group?.label) out.push({ no: '', label: area.label })
    return out
  }
  if (path === '/portal/admin') return [{ no: '06', label: 'Adminpanel' }]
  // Längster passender Eintrag der Navigation (Unterseiten wie /portal/changelog/github zählen zum Changelog)
  const nav = [...PORTAL_NAV].filter(n => path === n.to || path.startsWith(`${n.to}/`)).sort((a, b) => b.to.length - a.to.length)[0]
  if (nav) {
    const out: PlaceCrumb[] = [{ no: nav.no, label: nav.label }]
    if (nav.to !== path) out.push({ no: '', label: path.slice(nav.to.length + 1).replace(/[-/]/g, ' ') })
    return out
  }
  return [{ no: '', label: path }]
}

/** Bereich für „Nach Seite“: erster Teil des Orts */
export function placeArea(crumbs: PlaceCrumb[]): string {
  const c = crumbs[0]
  return c ? `${c.no ? `${c.no} ` : ''}${c.label}` : '–'
}

export function placeText(crumbs: PlaceCrumb[], tab?: string | null): string {
  return [...crumbs.map(c => c.label), ...(tab ? [tab] : [])].join(' › ')
}
