import { describe, expect, it } from 'vitest'
import { liveChanged, liveScopesForWrite, parseLiveScopes } from '../src/index.ts'

describe('liveScopesForWrite', () => {
  it('zählt Änderungen an einer Mission für die Mission und die Missionsliste', () => {
    expect(liveScopesForWrite('POST', '/api/missions/12/slot', 200)).toEqual({ scopes: ['mission:12', 'missions'] })
    expect(liveScopesForWrite('DELETE', '/api/missions/7', 204)).toEqual({ scopes: ['mission:7', 'missions'] })
    expect(liveScopesForWrite('POST', '/api/missions/3/bingo?x=1', 200)).toEqual({ scopes: ['mission:3', 'missions'] })
  })
  it('neue Mission nur für die Liste', () => {
    expect(liveScopesForWrite('POST', '/api/missions', 200)).toEqual({ scopes: ['missions'] })
  })
  it('Bilder brauchen die Mission vom Server', () => {
    expect(liveScopesForWrite('POST', '/api/gallery/55', 200)).toEqual({ scopes: ['portal'], galleryImageId: 55 })
  })
  it('Lesen, Fehler und stille Pfade zählen nicht', () => {
    expect(liveScopesForWrite('GET', '/api/missions/12', 200)).toBeNull()
    expect(liveScopesForWrite('POST', '/api/missions/12/slot', 409)).toBeNull()
    expect(liveScopesForWrite('POST', '/api/presence', 200)).toBeNull()
    expect(liveScopesForWrite('PATCH', '/api/account/settings', 200)).toBeNull()
    expect(liveScopesForWrite('POST', '/api/mission-drafts/4', 200)).toBeNull()
    expect(liveScopesForWrite('POST', '/api/notifications/read', 200)).toBeNull()
    expect(liveScopesForWrite('POST', '/api/dev/db/query', 200)).toBeNull()
  })
  it('sonst das Portal (Dashboard)', () => {
    expect(liveScopesForWrite('POST', '/api/leave', 200)).toEqual({ scopes: ['portal'] })
    expect(liveScopesForWrite('PATCH', '/api/admin/settings', 200)).toEqual({ scopes: ['portal'] })
    expect(liveScopesForWrite('POST', '/api/accounts-x', 200)).toEqual({ scopes: ['portal'] })
  })
})

describe('parseLiveScopes', () => {
  it('lässt nur bekannte Bereiche durch, ohne Doppelte', () => {
    expect(parseLiveScopes('mission:4, missions,portal,foo,mission:x,mission:4')).toEqual(['mission:4', 'missions', 'portal'])
    expect(parseLiveScopes(['mission:1', 'missions'])).toEqual(['mission:1', 'missions'])
    expect(parseLiveScopes(undefined)).toEqual([])
  })
})

describe('liveChanged', () => {
  it('meldet nur Änderungen an schon gesehenen Bereichen', () => {
    expect(liveChanged({ a: 1 }, { a: 1 }, ['a'])).toBe(false)
    expect(liveChanged({ a: 1 }, { a: 2 }, ['a'])).toBe(true)
    expect(liveChanged({}, { a: 2 }, ['a'])).toBe(false)
    expect(liveChanged({ a: 0 }, { a: 1 }, ['a'])).toBe(true)
    expect(liveChanged({ a: 1 }, {}, ['a'])).toBe(false)
  })
})
