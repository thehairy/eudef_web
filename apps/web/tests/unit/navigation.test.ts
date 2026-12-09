import { describe, expect, it } from 'vitest'
import { groupNav, PORTAL_NAV, visibleNav } from '../../app/utils/navigation.ts'

describe('groupNav', () => {
  it('fasst 06 Adminpanel mit seinen Unterpunkten zusammen, andere Unterpunkte bleiben einzeln', () => {
    const groups = groupNav(PORTAL_NAV)
    const admin = groups.find(g => g.item.no === '06')
    expect(admin?.children.map(c => c.no)).toEqual(['06.1', '06.2', '06.3', '06.4', '06.5', '06.6'])
    expect(groups.find(g => g.item.no === '02.1')?.children).toEqual([])
    expect(groups.find(g => g.item.no === '07')?.children).toEqual([])
    expect(groups.flatMap(g => [g.item, ...g.children])).toEqual(PORTAL_NAV)
  })

  it('ohne sichtbaren Oberpunkt stehen die Unterpunkte einzeln', () => {
    const items = PORTAL_NAV.filter(i => i.no !== '06')
    expect(groupNav(items).find(g => g.item.no === '06.2')?.children).toEqual([])
  })

  it('Bereiche des Adminpanels führen zu /portal/admin/<bereich> und sind mit ihren Rechten sichtbar', () => {
    const admin = groupNav(PORTAL_NAV).find(g => g.item.no === '06')!
    expect(admin.children.map(c => `${c.label} ${c.to}`)).toEqual([
      'Missionen /portal/admin/missionen',
      'Rollen & Bereiche /portal/admin/rollen',
      'Personal /portal/admin/personal',
      'Verbindungen /portal/admin/verbindungen',
      'Portal & Rechte /portal/admin/portal',
      'Shop /portal/admin/shop',
    ])
    const ts = visibleNav(PORTAL_NAV, k => k === 'teamspeak.manage', false).map(i => i.no)
    expect(ts).toContain('06.4')
    expect(ts).not.toContain('06.1')
  })
})
