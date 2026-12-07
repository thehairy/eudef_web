import { describe, expect, it } from 'vitest'
import {
  normalizeRequestPath, VIEW_AS_MINUTES, viewAsActive, viewAsDurationMin, viewAsEndOf, viewAsMinutesLeft, viewAsRefusal,
  viewAsRequestKind, viewAsUntil, viewAsWriteMessage, type ViewAsTarget, type ViewAsViewer,
} from '../src/view-as.ts'

const su: ViewAsViewer = { memberId: 1, state: 'member', isSuperuser: true }
const person = (over: Partial<ViewAsTarget> = {}): ViewAsTarget => ({ id: 2, kind: 'person', isSuperuser: false, dischargedOn: null, ...over })
const NOW = new Date('2026-12-07T18:00:00Z')
const at = (min: number) => new Date(NOW.getTime() + min * 60_000)

describe('Als Mitglied ansehen › wer wen', () => {
  it('Superuser dürfen aktive Mitglieder ansehen', () => {
    expect(viewAsRefusal(su, person())).toBeNull()
  })
  it('nur freigeschaltete Superuser', () => {
    expect(viewAsRefusal({ ...su, isSuperuser: false }, person())).toBe('no-superuser')
    expect(viewAsRefusal({ ...su, state: 'discharged' }, person())).toBe('no-superuser')
    expect(viewAsRefusal({ ...su, state: 'locked' }, person())).toBe('no-superuser')
    expect(viewAsRefusal({ ...su, memberId: null }, person())).toBe('no-superuser')
  })
  it('nicht sich selbst, keine anderen Superuser, keine Entlassenen, keine Platzhalter', () => {
    expect(viewAsRefusal(su, null)).toBe('missing')
    expect(viewAsRefusal(su, person({ id: 1 }))).toBe('self')
    expect(viewAsRefusal(su, person({ isSuperuser: true }))).toBe('superuser')
    expect(viewAsRefusal(su, person({ dischargedOn: '2026-11-30' }))).toBe('discharged')
    expect(viewAsRefusal(su, person({ kind: 'placeholder' }))).toBe('placeholder')
  })
})

describe('Als Mitglied ansehen › Zeit', () => {
  it('endet nach 30 Minuten, auf den Punkt', () => {
    const until = viewAsUntil(NOW)
    expect(until.getTime() - NOW.getTime()).toBe(VIEW_AS_MINUTES * 60_000)
    expect(viewAsActive({ expiresAt: until, endedAt: null }, at(29.99))).toBe(true)
    expect(viewAsActive({ expiresAt: until, endedAt: null }, until)).toBe(false)
    expect(viewAsActive({ expiresAt: until, endedAt: at(5) }, at(6))).toBe(false)
  })
  it('Restzeit aufgerundet', () => {
    const until = viewAsUntil(NOW)
    expect(viewAsMinutesLeft(until, NOW)).toBe(30)
    expect(viewAsMinutesLeft(until, at(2.5))).toBe(28)
    expect(viewAsMinutesLeft(until.toISOString(), at(29.9))).toBe(1)
    expect(viewAsMinutesLeft(until, at(31))).toBe(0)
  })
  it('Ende und Dauer fürs Protokoll', () => {
    const row = { startedAt: NOW, expiresAt: viewAsUntil(NOW), endedAt: null }
    expect(viewAsEndOf(row, at(10))).toBeNull()
    expect(viewAsDurationMin(row, at(10))).toBe(10)
    // nie beendet, abgelaufen: zählt bis zum Ablauf
    expect(viewAsEndOf(row, at(90))).toEqual(row.expiresAt)
    expect(viewAsDurationMin(row, at(90))).toBe(30)
    // beendet nach 6 Minuten
    expect(viewAsDurationMin({ ...row, endedAt: at(6) }, at(90))).toBe(6)
    // spät vermerktes Ende zählt höchstens bis zum Ablauf
    expect(viewAsEndOf({ ...row, endedAt: at(45) }, at(90))).toEqual(row.expiresAt)
    // sofort beendet: mindestens 1 Minute
    expect(viewAsDurationMin({ ...row, endedAt: at(0.1) }, at(1))).toBe(1)
  })
})

describe('Als Mitglied ansehen › nur lesen', () => {
  it('lesen geht durch', () => {
    expect(viewAsRequestKind('GET', '/api/dashboard')).toBe('read')
    expect(viewAsRequestKind('get', '/portal/profil?x=1')).toBe('read')
    expect(viewAsRequestKind('HEAD', '/api/notifications')).toBe('read')
    expect(viewAsRequestKind('OPTIONS', '/api/presence')).toBe('read')
  })
  it('alles Ändernde wird abgelehnt, egal wohin', () => {
    for (const m of ['POST', 'PUT', 'PATCH', 'DELETE', 'post', 'PROPFIND']) expect(viewAsRequestKind(m, '/api/notifications/read')).toBe('write')
    expect(viewAsRequestKind('POST', '/api/presence')).toBe('write')
    expect(viewAsRequestKind('POST', '/api/auth/logout')).toBe('write')
    expect(viewAsRequestKind('POST', '/api/dev/view-as/start')).toBe('write')
    expect(viewAsRequestKind('DELETE', '/api/dev/view-as/end')).toBe('write')
  })
  it('nur POST auf „Ansicht beenden“ geht durch, auch mit Query und Schreibvarianten', () => {
    expect(viewAsRequestKind('POST', '/api/dev/view-as/end')).toBe('end')
    expect(viewAsRequestKind('POST', '/api/dev/view-as/end?x=1')).toBe('end')
    expect(viewAsRequestKind('POST', '/api//dev/view-as/end/')).toBe('end')
    expect(viewAsRequestKind('POST', '/api/dev/view-as/end/../start')).toBe('write')
    expect(viewAsRequestKind('POST', '/api/dev/view-as/endx')).toBe('write')
    expect(viewAsRequestKind('POST', '/api/dev/view-as/END')).toBe('write')
  })
  it('GETs mit Nebenwirkung sind gesperrt', () => {
    expect(viewAsRequestKind('GET', '/auth/discord?bleiben=1')).toBe('write')
    expect(viewAsRequestKind('GET', '/auth/discord/callback?code=x')).toBe('write')
    expect(viewAsRequestKind('GET', '//AUTH/Discord')).toBe('write')
    expect(viewAsRequestKind('GET', '/%61uth/discord')).toBe('write')
    expect(viewAsRequestKind('GET', '/api/account/skilltree/token?project=x')).toBe('write')
    expect(viewAsRequestKind('GET', '/authors')).toBe('read')
    expect(viewAsRequestKind('GET', '/api/auth/me')).toBe('read')
  })
  it('normalisiert Pfade', () => {
    expect(normalizeRequestPath('/API//Dev/?a=b')).toBe('/API/Dev')
    expect(normalizeRequestPath('')).toBe('/')
    expect(normalizeRequestPath('/api/dev///')).toBe('/api/dev')
    expect(normalizeRequestPath('/'.repeat(50_000))).toBe('/')
    expect(normalizeRequestPath(`/a${'/'.repeat(50_000)}b`)).toBe('/a/b')
    expect(normalizeRequestPath('/%E0%A4%A')).toBe('/%E0%A4%A')
  })
  it('Meldung nennt die Person', () => {
    expect(viewAsWriteMessage('E2E-Muster-1')).toContain('E2E-Muster-1')
    expect(viewAsWriteMessage('E2E-Muster-1')).toMatch(/^Nur lesen/)
  })
})
