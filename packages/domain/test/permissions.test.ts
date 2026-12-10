import { describe, expect, it } from 'vitest'
import { effectivePermissions, type GrantTable } from '../src/effective-permissions.ts'
import { PERMISSION_KEYS, PERMISSIONS, SANCTION_LEVELS, isPermissionKey } from '../src/permissions.ts'

describe('Rechte-Katalog', () => {
  it('enthält die 34 Funktionen der Demo, changelog.edit, teamspeak.manage, promo.review, notify.send, landing.edit, training.milestones, gallery.moderate, status.manage, aar.questions, aar.candidate.decide, candidate.mentor, slots.assignAny, bingo.manage, person.activity, arsenal.view, arsenal.edit, shop.catalog, shop.purchases, shop.custom, shop.services und shop.market, ohne Doppelte', () => {
    expect(PERMISSIONS).toHaveLength(55)
    expect(new Set(PERMISSION_KEYS).size).toBe(55)
  })

  it('jede Sanktionsebene hat ihr Recht', () => {
    for (const level of SANCTION_LEVELS) expect(isPermissionKey(level.permission)).toBe(true)
  })
})

// Ausschnitt der Vergabe aus der Funktionsdokumentation (synthetische Personen).
const grants: GrantTable = {
  byCareer: {
    Zugführung: ['mission.create', 'slots.own'],
  },
  byPost: {
    'Zugführer': ['mission.create', 'slots.own', 'sanc.zgf'],
    'Leiter 1. OE': ['person.leave', 'member.onboard', 'person.notes'],
    'Ausbilder': ['person.unlock'],
  },
  direct: [],
}

describe('Wirksame Rechte', () => {
  it('Superuser hat alle Funktionen', () => {
    const eff = effectivePermissions({ isSuperuser: true, career: 'Mannschaft', posts: [] }, grants)
    expect(eff.size).toBe(55)
    expect(eff.get('mission.approve')).toEqual([{ kind: 'superuser' }])
  })

  it('Vereinigung aus Laufbahn und Dienstposten, mit Quellen', () => {
    const eff = effectivePermissions({ isSuperuser: false, career: 'Zugführung', posts: ['Zugführer', 'Leiter 1. OE'] }, grants)
    expect([...eff.keys()].sort()).toEqual(
      ['member.onboard', 'mission.create', 'person.leave', 'person.notes', 'sanc.zgf', 'slots.own'],
    )
    expect(eff.get('mission.create')).toEqual([
      { kind: 'career', name: 'Zugführung' },
      { kind: 'post', name: 'Zugführer' },
    ])
  })

  it('direkte Vergabe zählt, unbekannte Schlüssel nicht', () => {
    const eff = effectivePermissions(
      { isSuperuser: false, career: 'Mannschaft', posts: [] },
      { ...grants, direct: ['person.notes', 'gibt.es.nicht'] },
    )
    expect([...eff.keys()]).toEqual(['person.notes'])
  })

  it('ohne Laufbahn, Posten und Vergabe: keine Rechte', () => {
    expect(effectivePermissions({ isSuperuser: false, career: null, posts: [] }, grants).size).toBe(0)
  })
})
