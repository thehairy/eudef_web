import { describe, expect, it } from 'vitest'
import { groupNav, PORTAL_NAV } from '../../app/utils/navigation.ts'

describe('groupNav', () => {
  it('fasst 06 Adminpanel mit seinen Unterpunkten zusammen, andere Unterpunkte bleiben einzeln', () => {
    const groups = groupNav(PORTAL_NAV)
    const admin = groups.find(g => g.item.no === '06')
    expect(admin?.children.map(c => c.no)).toEqual(['06.1', '06.2', '06.3', '06.4', '06.5', '06.6', '06.7', '06.8', '06.9', '06.10', '06.11'])
    expect(groups.find(g => g.item.no === '02.1')?.children).toEqual([])
    expect(groups.find(g => g.item.no === '07')?.children).toEqual([])
    expect(groups.flatMap(g => [g.item, ...g.children])).toEqual(PORTAL_NAV)
  })

  it('ohne sichtbaren Oberpunkt stehen die Unterpunkte einzeln', () => {
    const items = PORTAL_NAV.filter(i => i.no !== '06')
    expect(groupNav(items).find(g => g.item.no === '06.6')?.children).toEqual([])
  })
})
