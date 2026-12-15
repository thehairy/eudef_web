import { describe, expect, it } from 'vitest'
import { arrangeNav, blockedNavPaths, navPathBlocked, normalizePortalNavSettings, PORTAL_NAV } from '../src/index.ts'

const KNOWN = PORTAL_NAV.map(n => n.to)

describe('Navigation anpassen', () => {
  it('ohne Einstellung bleiben Reihenfolge und Nummern wie im Code', () => {
    const out = arrangeNav(PORTAL_NAV, { order: [], items: {} })
    expect(out.map(i => [i.to, i.no, i.label])).toEqual(PORTAL_NAV.map(i => [i.to, i.no, i.label]))
  })

  it('Hauptpunkte ziehen ihre Unterpunkte mit, Nummern folgen der Reihenfolge', () => {
    const out = arrangeNav(PORTAL_NAV, { order: ['/portal/mitglieder', '/portal'], items: { '/portal/oes': { label: 'Einheiten' } } })
    expect(out[0]).toMatchObject({ to: '/portal/mitglieder', no: '01' })
    expect(out[1]).toMatchObject({ to: '/portal/organigramm', no: '01.1', sub: true })
    expect(out[2]).toMatchObject({ to: '/portal/oes', no: '01.2', label: 'Einheiten', defaultLabel: 'Organisationseinheiten' })
    expect(out.find(i => i.to === '/portal')?.no).toBe('02')
  })

  it('bereinigt Unbekanntes, „Alle“ und Einschränkungen am Dashboard', () => {
    const s = normalizePortalNavSettings({
      order: ['/gibtsnicht', '/portal/shop', '/portal/shop'],
      items: { '/portal': { visibility: 'su' }, '/portal/shop': { visibility: 'test', label: '  ' }, '/portal/lexikon': { visibility: 'all' }, '/x': { label: 'y' } },
    }, KNOWN)
    expect(s).toEqual({ order: ['/portal/shop'], items: { '/portal/shop': { visibility: 'test' } } })
  })

  it('sperrt Seiten je nach Stufe, gesperrte Hauptpunkte nehmen Unterpunkte mit', () => {
    const arranged = arrangeNav(PORTAL_NAV, normalizePortalNavSettings({
      items: { '/portal/lexikon': { visibility: 'test' }, '/portal/kalender': { visibility: 'su' }, '/portal/wunschwand': { visibility: 'off' } },
    }, KNOWN))
    const member = blockedNavPaths(arranged, { isSuperuser: false, isTester: false })
    expect(member).toEqual(expect.arrayContaining(['/portal/lexikon', '/portal/modset', '/portal/kalender', '/portal/wunschwand']))
    const tester = blockedNavPaths(arranged, { isSuperuser: false, isTester: true })
    expect(tester).toEqual(['/portal/kalender', '/portal/wunschwand'])
    expect(blockedNavPaths(arranged, { isSuperuser: true, isTester: false })).toEqual([])
    expect(navPathBlocked('/portal/lexikon/', member)).toBe(true)
    expect(navPathBlocked('/portal/lexikonx', member)).toBe(false)
  })
})
